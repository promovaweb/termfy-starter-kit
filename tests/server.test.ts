/**
 * End-to-end tests of the web mode (spec 1.0.0-web-mode): first-user setup,
 * web session, API scopes, API tokens, MCP over HTTP with a token, and the
 * full OAuth 2.1 flow used by ChatGPT and claude.ai (registration, PKCE,
 * consent, token, refresh rotation and reuse detection). The server runs
 * on a free port with no web app and an isolated `<BIN>_HOME`.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { HOME_VARIABLE, MASTER_KEY_VARIABLE } from "../src/config/paths.ts";
import { setupCode } from "../src/auth/index.ts";
import { startServer, type RunningServer } from "../src/server/index.ts";

let dir = "";
let running: RunningServer;
let base = "";
let cookie = "";
const previousHome = process.env[HOME_VARIABLE];
const previousKey = process.env[MASTER_KEY_VARIABLE];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "termfy-server-"));
  process.env[HOME_VARIABLE] = dir;
  delete process.env[MASTER_KEY_VARIABLE];
  running = await startServer({ host: "127.0.0.1", port: 0, web: null, log: false });
  base = running.ctx.publicUrl;
});

afterAll(async () => {
  await running.stop();
  rmSync(dir, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env[HOME_VARIABLE];
  else process.env[HOME_VARIABLE] = previousHome;
  if (previousKey === undefined) delete process.env[MASTER_KEY_VARIABLE];
  else process.env[MASTER_KEY_VARIABLE] = previousKey;
});

function api(path: string, init: RequestInit & { json?: unknown; auth?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = { origin: base };
  if (init.json !== undefined) headers["content-type"] = "application/json";
  if (init.auth) headers.authorization = `Bearer ${init.auth}`;
  else if (cookie) headers.cookie = cookie;
  return fetch(`${base}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) }, body: init.json !== undefined ? JSON.stringify(init.json) : init.body, redirect: "manual" });
}

/** Reads a JSON body without a declared shape (assertions check it). */
async function j(response: Response | Promise<Response>): Promise<any> {
  return (await response).json();
}

function rpc(method: string, params: unknown, id = 1) {
  return { jsonrpc: "2.0", id, method, params };
}

function mcp(token: string | null, body: unknown): Promise<Response> {
  return fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

describe("setup and session", () => {
  test("healthz and anonymous session", async () => {
    expect((await j(fetch(`${base}/healthz`))).ok).toBe(true);
    const session = await j(api("/api/v1/session"));
    expect(session).toEqual({ authenticated: false, username: null, needsSetup: true });
    expect((await api("/api/v1/overview")).status).toBe(401);
  });

  test("security headers on every answer", async () => {
    const response = await fetch(`${base}/healthz`);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  test("wrong setup code is refused, right one creates the user", async () => {
    const code = setupCode();
    const wrong = await api("/api/v1/setup", { method: "POST", json: { setupCode: "WRONG", username: "admin", password: "correct horse battery" } });
    expect(wrong.status).toBe(401);
    const weak = await api("/api/v1/setup", { method: "POST", json: { setupCode: setupCode(), username: "admin", password: "short" } });
    expect(weak.status).toBe(400);
    const ok = await api("/api/v1/setup", { method: "POST", json: { setupCode: code, username: "admin", password: "correct horse battery" } });
    expect(ok.status).toBe(201);
    cookie = (ok.headers.get("set-cookie") ?? "").split(";")[0]!;
    expect(cookie).toContain("_session=");
    const again = await api("/api/v1/setup", { method: "POST", json: { setupCode: "X", username: "b", password: "correct horse battery" } });
    expect(again.status).toBe(409);
  });

  test("login checks the password and cross-origin writes are refused", async () => {
    const bad = await api("/api/v1/session", { method: "POST", json: { username: "admin", password: "nope nope nope" } });
    expect(bad.status).toBe(401);
    const good = await api("/api/v1/session", { method: "POST", json: { username: "admin", password: "correct horse battery" } });
    expect(good.status).toBe(200);
    const csrf = await fetch(`${base}/api/v1/tokens`, { method: "POST", headers: { cookie, origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ name: "x", scopes: ["read"], expiresAt: null }) });
    expect(csrf.status).toBe(403);
  });

  test("overview and tools with the session", async () => {
    const overview = await j(api("/api/v1/overview"));
    expect(overview.auth.users).toBe(1);
    const tools = await j(api("/api/v1/tools"));
    expect(tools.map((t: { name: string }) => t.name)).toContain("server_status");
    const call = await j(api("/api/v1/tools/about", { method: "POST", json: {} }));
    expect(call.isError).toBe(false);
    expect(call.data.bin).toBeString();
    const openapi = await j(api("/api/v1/openapi.json"));
    expect(openapi.paths["/api/v1/tools/about"]).toBeDefined();
  });
});

describe("API tokens", () => {
  let readToken = "";
  let tokenId = "";

  test("create a read token; the value appears once", async () => {
    const created = await j(api("/api/v1/tokens", { method: "POST", json: { name: "ci", scopes: ["read"], expiresAt: null } }));
    readToken = created.token;
    tokenId = created.info.id;
    expect(readToken.length).toBeGreaterThan(30);
    const list = await j(api("/api/v1/tokens"));
    expect(JSON.stringify(list)).not.toContain(readToken);
  });

  test("a read token reads but cannot administer", async () => {
    expect((await api("/api/v1/overview", { auth: readToken })).status).toBe(200);
    expect((await api("/api/v1/tokens", { auth: readToken })).status).toBe(403);
    expect((await api("/api/v1/overview", { auth: "bogus" })).status).toBe(401);
  });

  test("MCP with a token: list tools and call a read-only tool", async () => {
    const list = await j(mcp(readToken, rpc("tools/list", {})));
    expect(list.result.tools.length).toBeGreaterThan(3);
    const call = await j(mcp(readToken, rpc("tools/call", { name: "about", arguments: {} })));
    expect(call.result.structuredContent.bin).toBeString();
  });

  test("MCP without a token answers 401 with resource metadata", async () => {
    const response = await mcp(null, rpc("tools/list", {}));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource/mcp");
  });

  test("revoked tokens stop working", async () => {
    expect((await api(`/api/v1/tokens/${tokenId}`, { method: "DELETE" })).status).toBe(204);
    expect((await mcp(readToken, rpc("tools/list", {}))).status).toBe(401);
  });
});

describe("OAuth 2.1", () => {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
  let clientId = "";
  let access = "";
  let refresh = "";

  test("discovery documents", async () => {
    const resource = await j(fetch(`${base}/.well-known/oauth-protected-resource/mcp`));
    expect(resource.resource).toBe(`${base}/mcp`);
    const metadata = await j(fetch(`${base}/.well-known/oauth-authorization-server`));
    expect(metadata.code_challenge_methods_supported).toEqual(["S256"]);
    expect(metadata.registration_endpoint).toBe(`${base}/oauth/register`);
  });

  test("dynamic registration", async () => {
    const response = await fetch(`${base}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "ChatGPT", redirect_uris: [redirectUri] }) });
    expect(response.status).toBe(201);
    clientId = (await j(response)).client_id;
  });

  test("authorize, consent, code exchange and MCP call", async () => {
    const query = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256", state: "s1", scope: "read write", resource: `${base}/mcp` });
    const anonymous = await fetch(`${base}/oauth/authorize?${query}`, { redirect: "manual" });
    expect(anonymous.headers.get("location")).toStartWith("/login?next=");
    const start = await fetch(`${base}/oauth/authorize?${query}`, { redirect: "manual", headers: { cookie } });
    const consent = start.headers.get("location")!;
    expect(consent).toStartWith("/oauth/consent?request_id=");
    const requestId = new URL(consent, base).searchParams.get("request_id")!;
    const info = await j(api(`/oauth/authorize/request?request_id=${requestId}`));
    expect(info.clientName).toBe("ChatGPT");
    const decision = await j(api("/oauth/authorize", { method: "POST", json: { request_id: requestId, approve: true, scopes: ["read"] } }));
    const back = new URL(decision.redirect);
    expect(back.searchParams.get("state")).toBe("s1");
    const code = back.searchParams.get("code")!;

    const badVerifier = await fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, redirect_uri: redirectUri, code_verifier: "x".repeat(50) }) });
    expect(badVerifier.status).toBe(400);
  });

  test("full exchange with a fresh code", async () => {
    const query = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256", scope: "read" });
    const start = await fetch(`${base}/oauth/authorize?${query}`, { redirect: "manual", headers: { cookie } });
    const requestId = new URL(start.headers.get("location")!, base).searchParams.get("request_id")!;
    const decision = await j(api("/oauth/authorize", { method: "POST", json: { request_id: requestId, approve: true } }));
    const code = new URL(decision.redirect).searchParams.get("code")!;
    const tokens = await j(fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, redirect_uri: redirectUri, code_verifier: verifier }) }));
    access = tokens.access_token;
    refresh = tokens.refresh_token;
    expect(tokens.scope).toBe("read");
    const call = await j(mcp(access, rpc("tools/call", { name: "about", arguments: {} })));
    expect(call.result.structuredContent.bin).toBeString();
    expect((await api("/api/v1/overview", { auth: access })).status).toBe(403);
  });

  test("a read grant cannot call tools that change data", async () => {
    const response = await mcp(access, rpc("tools/call", { name: "config_set", arguments: { key: "output.format", value: "json" } }));
    expect(response.status).toBe(403);
    expect(response.headers.get("www-authenticate")).toContain("insufficient_scope");
  });

  test("refresh rotates and reuse revokes the grant", async () => {
    const rotated = await j(fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: clientId }) }));
    expect(rotated.refresh_token).not.toBe(refresh);
    const reuse = await fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: clientId }) });
    expect(reuse.status).toBe(400);
    expect((await mcp(rotated.access_token, rpc("tools/list", {}))).status).toBe(401);
  });

  test("clients are listed and revocable", async () => {
    const clients = await j(api("/api/v1/oauth/clients"));
    expect(clients.some((c: { clientId: string }) => c.clientId === clientId)).toBe(true);
    expect((await api(`/api/v1/oauth/clients/${clientId}`, { method: "DELETE" })).status).toBe(204);
  });
});

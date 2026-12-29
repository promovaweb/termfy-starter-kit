/**
 * Tests for kit 1.1.0 access management and diagnostics:
 * - `generatePassword` and login with a generated password
 * - `rotateApiToken` (old rejected, new accepted, scopes, three expiry modes, missing id)
 * - `checkServerConnect` (every check in ok and failure states, injected fetch, no redirects)
 * - 401 access log reasons (`missing`, `malformed`, `unknown`, `expired`, `wrong_resource`)
 *   without leaking tokens and without changing HTTP responses.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExitCode } from "../src/app/exit-codes.ts";
import { AppError } from "../src/app/errors.ts";
import { manifest } from "../src/app/manifest.ts";
import {
  authenticateBearer,
  authorizationServerMetadata,
  checkBearer,
  createApiToken,
  createUser,
  generatePassword,
  listApiTokens,
  mcpResource,
  protectedResourceMetadata,
  revokeApiToken,
  rotateApiToken,
  verifyLogin,
  wwwAuthenticate,
} from "../src/auth/index.ts";
import { sha256 } from "../src/auth/crypto.ts";
import { mutateAuth } from "../src/auth/store.ts";
import { HOME_VARIABLE, MASTER_KEY_VARIABLE, paths } from "../src/config/paths.ts";
import { checkServerConnect, type ConnectFetch } from "../src/server/connect.ts";
import { startServer } from "../src/server/index.ts";

let dir = "";
const previousHome = process.env[HOME_VARIABLE];
const previousKey = process.env[MASTER_KEY_VARIABLE];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "termfy-access-"));
  process.env[HOME_VARIABLE] = dir;
  delete process.env[MASTER_KEY_VARIABLE];
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env[HOME_VARIABLE];
  else process.env[HOME_VARIABLE] = previousHome;
  if (previousKey === undefined) delete process.env[MASTER_KEY_VARIABLE];
  else process.env[MASTER_KEY_VARIABLE] = previousKey;
});

describe("generated passwords", () => {
  test("generatePassword creates 24 unambiguous characters and logs in", async () => {
    const pw1 = generatePassword();
    const pw2 = generatePassword();
    expect(pw1).toHaveLength(24);
    expect(pw2).toHaveLength(24);
    expect(pw1).not.toBe(pw2);
    expect(pw1).not.toMatch(/[0Oo1Iil]/);

    createUser("alice", pw1);
    expect(await verifyLogin("alice", pw1)).toBe(true);
    expect(await verifyLogin("alice", pw2)).toBe(false);
  });
});

describe("API token rotation", () => {
  test("rotates token atomically: old rejected, new accepted, name and scopes kept", async () => {
    const created = createApiToken("ci", ["read", "write"], null);
    const rotated = rotateApiToken(created.info.id);

    expect(rotated.replaced).toBe(created.info.id);
    expect(rotated.info.id).not.toBe(created.info.id);
    expect(rotated.token).not.toBe(created.token);
    expect(rotated.info.name).toBe("ci");
    expect(rotated.info.scopes).toEqual(["read", "write"]);
    expect(rotated.info.expiresAt).toBeNull();

    const oldCheck = await checkBearer(`Bearer ${created.token}`, "https://example.com/mcp");
    expect(oldCheck).toEqual({ principal: null, reason: "unknown" });

    const newPrincipal = await authenticateBearer(`Bearer ${rotated.token}`, "https://example.com/mcp");
    expect(newPrincipal).not.toBeNull();
    expect(newPrincipal?.subject).toBe(rotated.info.id);
    expect(newPrincipal?.scopes).toEqual(["read", "write"]);

    const listed = listApiTokens();
    expect(listed).toHaveLength(1);
    expect(listed[0]!.id).toBe(rotated.info.id);
  });

  test("preserves expiry duration when omitted, clears with null, sets explicit future date", () => {
    // 1. No expiry stays null
    const noExp = createApiToken("permanent", ["read"], null);
    const noExpRotated = rotateApiToken(noExp.info.id);
    expect(noExpRotated.info.expiresAt).toBeNull();

    // 2. Expiring token keeps original duration counted from now
    const tenDaysMs = 10 * 86_400_000;
    const exp = createApiToken("temp", ["read"], new Date(Date.now() + tenDaysMs).toISOString());
    const originalDuration = Date.parse(exp.info.expiresAt!) - Date.parse(exp.info.createdAt);
    const before = Date.now();
    const expRotated = rotateApiToken(exp.info.id);
    const after = Date.now();
    expect(expRotated.info.expiresAt).not.toBeNull();
    const rotatedMs = Date.parse(expRotated.info.expiresAt!);
    expect(rotatedMs).toBeGreaterThanOrEqual(before + originalDuration - 1000);
    expect(rotatedMs).toBeLessThanOrEqual(after + originalDuration + 1000);

    // 3a. Explicit null removes expiry
    const cleared = rotateApiToken(expRotated.info.id, null);
    expect(cleared.info.expiresAt).toBeNull();

    // 3b. Explicit future ISO date sets new expiry
    const explicit = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const updated = rotateApiToken(cleared.info.id, explicit);
    expect(updated.info.expiresAt).toBe(explicit);

    // Past date fails with USAGE
    expect(() => rotateApiToken(updated.info.id, new Date(Date.now() - 60_000).toISOString())).toThrow(AppError);
  });

  test("rotating a non-existent id fails with NOT_FOUND without touching the vault", () => {
    const created = createApiToken("keep", ["read"], null);
    const beforeRaw = readFileSync(paths.credentials(), "utf8");

    let caught: unknown;
    try {
      rotateApiToken("tok_doesnotexist");
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe(ExitCode.NOT_FOUND);
    expect(readFileSync(paths.credentials(), "utf8")).toBe(beforeRaw);
    expect(listApiTokens().map((t) => t.id)).toEqual([created.info.id]);
  });
});

describe("server connect", () => {
  const PUBLIC = "https://tools.example.com";

  function healthyFetch(
    publicUrl = PUBLIC,
    overrides: Partial<Record<string, (init?: RequestInit) => Response | Promise<Response>>> = {},
  ): ConnectFetch {
    return async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      expect(init?.redirect).toBe("manual");
      const path = new URL(url).pathname;
      if (overrides[path]) return overrides[path]!(init);
      if (path === "/healthz") {
        return new Response(JSON.stringify({ ok: true, name: manifest.bin, version: manifest.version }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (path === "/.well-known/oauth-protected-resource/mcp") {
        return new Response(JSON.stringify(protectedResourceMetadata(publicUrl)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (path === "/.well-known/oauth-authorization-server") {
        return new Response(JSON.stringify(authorizationServerMetadata(publicUrl)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (path === "/mcp") {
        return new Response(JSON.stringify({ error: { code: "unauthenticated", message: "Send a bearer token." } }), {
          status: 401,
          headers: { "content-type": "application/json", "www-authenticate": wwwAuthenticate(publicUrl) },
        });
      }
      return new Response("not found", { status: 404 });
    };
  }

  test("all checks pass on a healthy HTTPS port 443 endpoint", async () => {
    const report = await checkServerConnect({ publicUrl: PUBLIC, fetch: healthyFetch(PUBLIC) });
    expect(report.ok).toBe(true);
    expect(report.mcpUrl).toBe(mcpResource(PUBLIC));
    expect(report.checks.map((c) => [c.name, c.status])).toEqual([
      ["public-url", "ok"],
      ["https", "ok"],
      ["port-443", "ok"],
      ["healthz", "ok"],
      ["resource-metadata", "ok"],
      ["oauth-metadata", "ok"],
      ["mcp-challenge", "ok"],
    ]);
    expect(report.steps.join("\n")).toContain(mcpResource(PUBLIC));
  });

  test("missing public URL fails and skips remaining checks", async () => {
    const report = await checkServerConnect({ publicUrl: "", fetch: healthyFetch() });
    expect(report.ok).toBe(false);
    expect(report.checks[0]).toMatchObject({ name: "public-url", status: "fail" });
    expect(report.checks[0]!.fix).toBeTruthy();
    expect(report.checks.slice(1).every((c) => c.status === "skipped")).toBe(true);
  });

  test("HTTP URL fails the https check", async () => {
    const httpUrl = "http://tools.example.com";
    const report = await checkServerConnect({ publicUrl: httpUrl, fetch: healthyFetch(httpUrl) });
    expect(report.ok).toBe(false);
    expect(report.checks.find((c) => c.name === "https")?.status).toBe("fail");
    expect(report.checks.find((c) => c.name === "port-443")?.status).toBe("warn");
  });

  test("non-443 HTTPS port warns without failing the report", async () => {
    const alt = "https://tools.example.com:8443";
    const report = await checkServerConnect({ publicUrl: alt, fetch: healthyFetch(alt) });
    expect(report.ok).toBe(true);
    expect(report.checks.find((c) => c.name === "port-443")?.status).toBe("warn");
    expect(report.checks.find((c) => c.name === "port-443")?.fix).toBeTruthy();
  });

  test("healthz network failure skips dependent checks", async () => {
    const report = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, {
        "/healthz": () => {
          throw new Error("ECONNREFUSED");
        },
      }),
    });
    expect(report.ok).toBe(false);
    expect(report.checks.find((c) => c.name === "healthz")?.status).toBe("fail");
    expect(report.checks.find((c) => c.name === "resource-metadata")?.status).toBe("skipped");
    expect(report.checks.find((c) => c.name === "oauth-metadata")?.status).toBe("skipped");
    expect(report.checks.find((c) => c.name === "mcp-challenge")?.status).toBe("skipped");
  });

  test("healthz redirect or wrong binary name fails and skips dependent checks", async () => {
    const redirected = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, {
        "/healthz": () => new Response(null, { status: 302, headers: { location: "https://other.example" } }),
      }),
    });
    expect(redirected.ok).toBe(false);
    expect(redirected.checks.find((c) => c.name === "healthz")?.status).toBe("fail");
    expect(redirected.checks.find((c) => c.name === "mcp-challenge")?.status).toBe("skipped");

    const wrongBin = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, {
        "/healthz": () => new Response(JSON.stringify({ ok: true, name: "other-bin" }), { status: 200 }),
      }),
    });
    expect(wrongBin.ok).toBe(false);
    expect(wrongBin.checks.find((c) => c.name === "healthz")?.status).toBe("fail");
  });

  test("resource-metadata mismatch fails", async () => {
    const report = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, {
        "/.well-known/oauth-protected-resource/mcp": () =>
          new Response(JSON.stringify({ resource: "https://wrong.example/mcp" }), { status: 200 }),
      }),
    });
    expect(report.ok).toBe(false);
    expect(report.checks.find((c) => c.name === "resource-metadata")?.status).toBe("fail");
  });

  test("oauth-metadata missing issuer, PKCE S256 or registration fails", async () => {
    const report = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, {
        "/.well-known/oauth-authorization-server": () =>
          new Response(JSON.stringify({ issuer: "https://wrong.example", code_challenge_methods_supported: ["plain"] }), { status: 200 }),
      }),
    });
    expect(report.ok).toBe(false);
    const check = report.checks.find((c) => c.name === "oauth-metadata");
    expect(check?.status).toBe("fail");
    expect(check?.detail).toContain("issuer");
    expect(check?.detail).toContain("S256");
    expect(check?.detail).toContain("registration_endpoint");
  });

  test("mcp-challenge fails on non-401 or missing resource_metadata header", async () => {
    const wrongStatus = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, { "/mcp": () => new Response("ok", { status: 200 }) }),
    });
    expect(wrongStatus.ok).toBe(false);
    expect(wrongStatus.checks.find((c) => c.name === "mcp-challenge")?.status).toBe("fail");

    const missingHeader = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, { "/mcp": () => new Response("nope", { status: 401 }) }),
    });
    expect(missingHeader.ok).toBe(false);
    expect(missingHeader.checks.find((c) => c.name === "mcp-challenge")?.status).toBe("fail");

    const elsewhere = await checkServerConnect({
      publicUrl: PUBLIC,
      fetch: healthyFetch(PUBLIC, {
        "/mcp": () => new Response("nope", { status: 401, headers: { "www-authenticate": wwwAuthenticate("https://wrong.example") } }),
      }),
    });
    expect(elsewhere.ok).toBe(false);
    expect(elsewhere.checks.find((c) => c.name === "mcp-challenge")?.detail).toContain("wrong.example");
  });
});

describe("401 access log reasons", () => {
  test("logs each 401 reason without leaking tokens and without changing HTTP responses", async () => {
    const logs: string[] = [];
    const running = await startServer({ host: "127.0.0.1", port: 0, web: null, log: (line) => logs.push(line) });
    const base = running.ctx.publicUrl;

    try {
      const postMcp = (authorization?: string) =>
        fetch(`${base}/mcp`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            ...(authorization !== undefined ? { authorization } : {}),
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
        });

      // 1. missing
      const resMissing = await postMcp();
      expect(resMissing.status).toBe(401);
      expect(resMissing.headers.get("www-authenticate")).toBe(wwwAuthenticate(base));
      expect(await resMissing.json()).toEqual({
        error: { code: "unauthenticated", message: "Send a bearer token: an API token or an OAuth access token." },
      });
      expect(logs.at(-1)).toContain("POST /mcp 401 ");
      expect(logs.at(-1)).toContain("auth=missing");

      // 2. malformed
      const basicSecret = "dXNlcjpzdXBlcnNlY3JldA==";
      const resMalformed = await postMcp(`Basic ${basicSecret}`);
      expect(resMalformed.status).toBe(401);
      expect(resMalformed.headers.get("www-authenticate")).toBe(wwwAuthenticate(base, "invalid_token"));
      expect(logs.at(-1)).toContain("auth=malformed");
      expect(logs.at(-1)).not.toContain(basicSecret);
      expect(logs.at(-1)).not.toContain("Basic");

      // 3. unknown (never existed & revoked)
      const unknownToken = `${manifest.bin}_AbCdEfGhIjKlMnOpQrStUvWxYz012345`;
      const resUnknown = await postMcp(`Bearer ${unknownToken}`);
      expect(resUnknown.status).toBe(401);
      expect(resUnknown.headers.get("www-authenticate")).toBe(wwwAuthenticate(base, "invalid_token"));
      expect(logs.at(-1)).toContain("auth=unknown");
      expect(logs.at(-1)).not.toContain(unknownToken);
      expect(logs.at(-1)).not.toContain(unknownToken.slice(0, 10));

      const toRevoke = createApiToken("revoked", ["read"], null);
      revokeApiToken(toRevoke.info.id);
      const resRevoked = await postMcp(`Bearer ${toRevoke.token}`);
      expect(resRevoked.status).toBe(401);
      expect(logs.at(-1)).toContain("auth=unknown");
      expect(logs.at(-1)).not.toContain(toRevoke.token);
      expect(logs.at(-1)).not.toContain(toRevoke.info.prefix);

      // 4. expired (API token)
      const toExpire = createApiToken("expiring", ["read"], new Date(Date.now() + 60_000).toISOString());
      mutateAuth((state) => {
        const stored = state.tokens.find((t) => t.id === toExpire.info.id);
        if (stored) stored.expiresAt = new Date(Date.now() - 1000).toISOString();
      });
      const resExpired = await postMcp(`Bearer ${toExpire.token}`);
      expect(resExpired.status).toBe(401);
      expect(resExpired.headers.get("www-authenticate")).toBe(wwwAuthenticate(base, "invalid_token"));
      expect(logs.at(-1)).toContain("auth=expired");
      expect(logs.at(-1)).not.toContain(toExpire.token);
      expect(logs.at(-1)).not.toContain(toExpire.info.prefix);

      // 5. wrong_resource (OAuth access token issued for another URL)
      const foreignAccess = "oat_foreignTokenSecretValue1234567890abcdef";
      const now = new Date().toISOString();
      const future = new Date(Date.now() + 3600_000).toISOString();
      mutateAuth((state) => {
        state.grants.push({
          id: "grant_wrong_res",
          clientId: "client_other",
          username: "admin",
          scopes: ["read"],
          resource: "https://other.example/mcp",
          refreshHash: sha256("ort_dummy"),
          retiredRefreshHashes: [],
          access: [{ hash: sha256(foreignAccess), expiresAt: future }],
          createdAt: now,
          lastUsedAt: now,
          expiresAt: future,
        });
      });
      const resWrongRes = await postMcp(`Bearer ${foreignAccess}`);
      expect(resWrongRes.status).toBe(401);
      expect(resWrongRes.headers.get("www-authenticate")).toBe(wwwAuthenticate(base, "invalid_token"));
      expect(logs.at(-1)).toContain("auth=wrong_resource");
      expect(logs.at(-1)).not.toContain(foreignAccess);
      // Expired and from another URL: the URL is the cause to fix.
      mutateAuth((state) => {
        for (const g of state.grants) for (const a of g.access) a.expiresAt = new Date(Date.now() - 1000).toISOString();
      });
      expect((await postMcp(`Bearer ${foreignAccess}`)).status).toBe(401);
      expect(logs.at(-1)).toContain("auth=wrong_resource");
      expect(logs.at(-1)).not.toContain("oat_");

      // Also check /api/v1/overview without credentials logs auth=missing
      const resApi = await fetch(`${base}/api/v1/overview`);
      expect(resApi.status).toBe(401);
      expect(logs.at(-1)).toContain("GET /api/v1/overview 401 ");
      expect(logs.at(-1)).toContain("auth=missing");
    } finally {
      await running.stop();
    }
  });
});

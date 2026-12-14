/**
 * Routes of the HTTP API `/api/v1` (spec 1.0.0-web-mode). Shapes and the
 * scope of each route are fixed in `api-types.ts`; this file only wires
 * them to the shared functions that the CLI, the MCP tools and the TUI
 * already use. Secrets never appear in an answer, except the plain API
 * token in the answer that creates it.
 */
import { z } from "zod";
import { manifest } from "../app/manifest.ts";
import {
  authSummary,
  consumeSetupCode,
  createApiToken,
  createSession,
  createUser,
  listApiTokens,
  listOAuthClients,
  normalizeScopes,
  RateLimiter,
  revokeApiToken,
  revokeOAuthClient,
  SCOPES,
  SESSION_SECONDS,
  verifyLogin,
} from "../auth/index.ts";
import { collectDoctorChecks } from "../cli/commands/doctor.ts";
import { root } from "../cli/commands.ts";
import { getCredential, listCredentials, mask, removeCredential, setCredential, validateName } from "../config/credentials.ts";
import { convertValue, definitionOf, getPath, readSettings, setPath, SETTINGS_SCHEMA, writeSettings } from "../config/settings.ts";
import { describeServer } from "../mcp/server.ts";
import { skillText } from "../skill/index.ts";
import type { AboutResponse, ConfigEntry, CredentialEntry, OverviewResponse, SessionResponse } from "./api-types.ts";
import { assertSameOrigin, HttpError, json, noContent, readJson, serializeCookie, type ServerContext } from "./http.ts";
import { openApiDocument } from "./openapi.ts";
import { requireScope, SESSION_COOKIE, sessionUser } from "./principal.ts";
import { callTool, listTools } from "./tool-bridge.ts";

const loginLimiter = new RateLimiter(10, 15 * 60_000);
const setupLimiter = new RateLimiter(10, 15 * 60_000);

const LoginBody = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(256) });
const SetupBody = z.object({ setupCode: z.string().min(1).max(64), username: z.string().min(1).max(64), password: z.string().min(1).max(256) });
const ConfigBody = z.object({ key: z.string().min(1).max(200), value: z.string().max(10_000) });
const CredentialBody = z.object({ name: z.string().min(1).max(64), value: z.string().min(1).max(10_000) });
const TokenBody = z.object({ name: z.string().min(1).max(80), scopes: z.array(z.enum(SCOPES as [string, ...string[]])).min(1), expiresAt: z.string().datetime().nullable() });

/**
 * Doctor checks that matter to a running server: the terminal checks
 * (stdin and stdout as TTY) describe the shell, not the service.
 */
function serverDoctor(): ReturnType<typeof collectDoctorChecks> {
  const report = collectDoctorChecks();
  const checks = report.checks.filter((c) => c.name !== "stdin" && c.name !== "stdout");
  return { ...report, checks, ok: checks.every((c) => c.status !== "fail") };
}

/** Identity of the binary. */
export function about(): AboutResponse {
  return { bin: manifest.bin, title: manifest.title, version: manifest.version, description: manifest.description, author: manifest.author, site: manifest.site, repository: manifest.repository, license: manifest.license };
}

function configEntries(): ConfigEntry[] {
  const settings = readSettings();
  return SETTINGS_SCHEMA.map((def) => ({
    key: def.key,
    type: def.type,
    value: getPath(settings, def.key) ?? def.default,
    default: def.default,
    ...(def.values ? { values: [...def.values] } : {}),
    description: def.description,
  }));
}

function credentialEntries(): CredentialEntry[] {
  return listCredentials().map((name) => {
    let masked = "";
    try {
      masked = mask(getCredential(name));
    } catch {
      masked = "";
    }
    return { name, masked };
  });
}

function sessionCookie(value: string, ctx: ServerContext, maxAge = SESSION_SECONDS): string {
  return serializeCookie(SESSION_COOKIE, value, { maxAge, secure: ctx.secure });
}

function tooMany(seconds: number): HttpError {
  return new HttpError(429, "rate_limited", `Too many attempts. Try again in ${seconds} seconds.`, undefined, { "retry-after": String(seconds) });
}

/** Handles `/api/v1/*`; returns null for other paths. */
export async function handleApi(request: Request, url: URL, ctx: ServerContext, address: string): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/v1/") && url.pathname !== "/api/v1") return null;
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  const route = `${method} ${path}`;

  // ------------------------------------------------------------- public
  if (route === "GET /api/v1/session") {
    const username = sessionUser(request);
    return json({ authenticated: Boolean(username), username, needsSetup: authSummary().needsSetup } satisfies SessionResponse);
  }
  if (route === "POST /api/v1/session") {
    assertSameOrigin(request, ctx);
    const wait = loginLimiter.hit(address);
    if (wait) throw tooMany(wait);
    const body = await readJson(request, LoginBody);
    if (!(await verifyLogin(body.username, body.password))) throw new HttpError(401, "invalid_login", "Wrong username or password.");
    loginLimiter.reset(address);
    const username = body.username.trim().toLowerCase();
    return json({ authenticated: true, username, needsSetup: false } satisfies SessionResponse, 200, { "set-cookie": sessionCookie(createSession(username), ctx) });
  }
  if (route === "DELETE /api/v1/session") {
    assertSameOrigin(request, ctx);
    return noContent({ "set-cookie": sessionCookie("", ctx, 0) });
  }
  if (route === "POST /api/v1/setup") {
    assertSameOrigin(request, ctx);
    if (!authSummary().needsSetup) throw new HttpError(409, "already_set_up", "The server already has a user. Log in instead.");
    const wait = setupLimiter.hit(address);
    if (wait) throw tooMany(wait);
    const body = await readJson(request, SetupBody);
    if (!consumeSetupCode(body.setupCode)) throw new HttpError(401, "invalid_setup_code", `Wrong setup code. It is printed by "${manifest.bin} serve" in the terminal.`);
    const user = createUser(body.username, body.password);
    return json({ authenticated: true, username: user.username, needsSetup: false } satisfies SessionResponse, 201, { "set-cookie": sessionCookie(createSession(user.username), ctx) });
  }
  if (route === "GET /api/v1/about") return json(about());
  if (route === "GET /api/v1/openapi.json") return json(openApiDocument(ctx, await listTools()));

  // -------------------------------------------------------------- read
  if (route === "GET /api/v1/overview") {
    await requireScope(request, ctx, "read");
    const catalog = describeServer();
    const overview: OverviewResponse = {
      about: about(),
      server: { publicUrl: ctx.publicUrl, mcpUrl: ctx.mcpUrl, host: ctx.host, port: ctx.port, startedAt: ctx.startedAt },
      auth: authSummary(),
      doctor: serverDoctor(),
      counts: { tools: catalog.tools.length, resources: catalog.resources.length, prompts: catalog.prompts.length, settings: SETTINGS_SCHEMA.length, credentials: listCredentials().length },
    };
    return json(overview);
  }
  if (route === "GET /api/v1/doctor") {
    await requireScope(request, ctx, "read");
    return json(serverDoctor());
  }
  if (route === "GET /api/v1/docs") {
    await requireScope(request, ctx, "read");
    return json({ markdown: skillText(root) });
  }
  if (route === "GET /api/v1/tools") {
    await requireScope(request, ctx, "read");
    return json(await listTools());
  }
  const toolMatch = /^\/api\/v1\/tools\/([A-Za-z0-9_.-]+)$/.exec(path);
  if (toolMatch && method === "POST") {
    const name = toolMatch[1]!;
    const tool = (await listTools()).find((t) => t.name === name);
    if (!tool) throw new HttpError(404, "not_found", `Tool "${name}" does not exist.`);
    await requireScope(request, ctx, tool.readOnly ? "read" : "write");
    let args: Record<string, unknown> = {};
    const text = await request.text();
    if (text.trim()) {
      try {
        const parsed: unknown = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("object");
        args = parsed as Record<string, unknown>;
      } catch {
        throw new HttpError(400, "invalid", "Send the tool arguments as a JSON object.");
      }
    }
    return json(await callTool(name, args));
  }
  if (route === "GET /api/v1/config") {
    await requireScope(request, ctx, "read");
    return json(configEntries());
  }

  // ------------------------------------------------------------- admin
  if (route === "PUT /api/v1/config") {
    await requireScope(request, ctx, "admin");
    const body = await readJson(request, ConfigBody);
    if (!definitionOf(body.key)) throw new HttpError(400, "invalid", `Unknown key "${body.key}".`);
    const settings = readSettings();
    setPath(settings, body.key, convertValue(body.key, body.value));
    writeSettings(settings);
    return json(configEntries().find((e) => e.key === body.key));
  }
  if (route === "GET /api/v1/credentials") {
    await requireScope(request, ctx, "admin");
    return json(credentialEntries());
  }
  if (route === "PUT /api/v1/credentials") {
    await requireScope(request, ctx, "admin");
    const body = await readJson(request, CredentialBody);
    const name = validateName(body.name);
    setCredential(name, body.value);
    return json({ name, masked: mask(body.value) } satisfies CredentialEntry);
  }
  const credentialMatch = /^\/api\/v1\/credentials\/([^/]+)$/.exec(path);
  if (credentialMatch && method === "DELETE") {
    await requireScope(request, ctx, "admin");
    if (!removeCredential(decodeURIComponent(credentialMatch[1]!))) throw new HttpError(404, "not_found", "Credential not found.");
    return noContent();
  }
  if (route === "GET /api/v1/tokens") {
    await requireScope(request, ctx, "admin");
    return json(listApiTokens());
  }
  if (route === "POST /api/v1/tokens") {
    await requireScope(request, ctx, "admin");
    const body = await readJson(request, TokenBody);
    return json(createApiToken(body.name, normalizeScopes(body.scopes), body.expiresAt), 201);
  }
  const tokenMatch = /^\/api\/v1\/tokens\/([A-Za-z0-9_]+)$/.exec(path);
  if (tokenMatch && method === "DELETE") {
    await requireScope(request, ctx, "admin");
    if (!revokeApiToken(tokenMatch[1]!)) throw new HttpError(404, "not_found", "Token not found.");
    return noContent();
  }
  if (route === "GET /api/v1/oauth/clients") {
    await requireScope(request, ctx, "admin");
    return json(listOAuthClients());
  }
  const clientMatch = /^\/api\/v1\/oauth\/clients\/([^/]+)$/.exec(path);
  if (clientMatch && method === "DELETE") {
    await requireScope(request, ctx, "admin");
    if (!revokeOAuthClient(decodeURIComponent(clientMatch[1]!))) throw new HttpError(404, "not_found", "OAuth client not found.");
    return noContent();
  }

  throw new HttpError(404, "not_found", `No route for ${method} ${path}.`);
}

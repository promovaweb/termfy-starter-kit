/**
 * OAuth 2.1 authorization server of the web mode (spec 1.0.0-web-mode),
 * so ChatGPT, claude.ai and other MCP clients connect to `/mcp`.
 *
 * - Discovery: RFC 8414 metadata at `/.well-known/oauth-authorization-server`
 *   (and the OpenID alias), RFC 9728 protected resource metadata at
 *   `/.well-known/oauth-protected-resource` and `.../mcp`.
 * - Clients: dynamic registration (RFC 7591, public clients) and Client ID
 *   Metadata Documents (an HTTPS `client_id`). Every client is public and
 *   protected by PKCE S256 and the exact redirect URI match.
 * - Authorization: `/oauth/authorize` validates the request, keeps it in
 *   memory for 10 minutes and sends the browser to the login page or to the
 *   consent page of the web app (`/oauth/consent?request_id=...`). The web
 *   app reads the request at `GET /oauth/authorize/request` and answers with
 *   `POST /oauth/authorize` `{ request_id, approve, scopes }`, which returns
 *   `{ redirect }`.
 * - Tokens: single-use codes (60 s, in memory), opaque access tokens (1 h)
 *   and rotating refresh tokens (30 days). Presenting a rotated refresh
 *   token revokes the whole grant. Tokens are stored as SHA-256 in the vault.
 * - Scopes: `read` and `write`. `admin` is never granted through OAuth.
 */
import { randomBytes } from "node:crypto";
import { manifest } from "../../app/manifest.ts";
import type { OAuthClientInfo, OAuthRouteContext, Principal, RouteHandler, Scope } from "../contract.ts";
import { isCodeChallenge, isCodeVerifier, randomSecret, s256, sha256 } from "../crypto.ts";
import { RateLimiter } from "../limiter.ts";
import { loadAuth, mutateAuth, nowIso, type StoredClient, type StoredGrant } from "../store.ts";
import { CimdError, CimdResolver, isCimdClientId } from "./cimd.ts";
import { matchRedirectUri, validRedirectUri } from "./redirect.ts";

/** Access token lifetime, in seconds. */
export const ACCESS_TOKEN_SECONDS = 3600;
/** Refresh token lifetime, in days (renewed on every rotation). */
export const REFRESH_TOKEN_DAYS = 30;
/** Authorization code lifetime, in milliseconds. */
export const CODE_TTL_MS = 60_000;
/** Pending authorization request lifetime, in milliseconds. */
export const REQUEST_TTL_MS = 10 * 60_000;
/** Scopes an OAuth client may receive. */
export const OAUTH_SCOPES: readonly Scope[] = Object.freeze(["read", "write"]);

const LAST_USED_RESOLUTION_MS = 60_000;
const MAX_REDIRECT_URIS = 10;
/** Authorization requests kept in memory while people log in and consent. */
export const MAX_PENDING_REQUESTS = 1000;

/** Client resolved for one request. */
interface ResolvedClient {
  clientId: string;
  name: string;
  redirectUris: string[];
  registration: "dcr" | "cimd";
}

/** Validated authorization request waiting for login and consent. */
interface PendingRequest {
  id: string;
  client: ResolvedClient;
  redirectUri: string;
  state: string | null;
  codeChallenge: string;
  scopes: Scope[];
  resource: string;
  expiresAt: number;
}

/** Issued authorization code. */
interface IssuedCode {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  scopes: Scope[];
  resource: string;
  username: string;
  client: ResolvedClient;
  expiresAt: number;
}

class OAuthError extends Error {
  constructor(
    readonly code: string,
    readonly description: string,
    readonly status = 400,
  ) {
    super(description);
  }
}

const pending = new Map<string, PendingRequest>();
const codes = new Map<string, IssuedCode>();
const cimd = new CimdResolver();
const tokenLimiter = new RateLimiter(60, 60_000);
const registerLimiter = new RateLimiter(20, 60_000);
const authorizeLimiter = new RateLimiter(30, 60_000);

/** Address used by the limits: the server resolves it, never a header read here. */
function callerOf(request: Request, ctx: OAuthRouteContext): string {
  return ctx.clientAddress?.(request) ?? "local";
}

function prune(): void {
  const now = Date.now();
  for (const [id, request] of pending) if (request.expiresAt <= now) pending.delete(id);
  for (const [code, issued] of codes) if (issued.expiresAt <= now) codes.delete(code);
}

/** Removes the trailing slash of a base URL. */
export function normalizeBase(url: string): string {
  return url.replace(/\/+$/, "");
}

/** The OAuth resource (RFC 8707) of the server: its MCP URL. */
export function mcpResource(publicUrl: string): string {
  return `${normalizeBase(publicUrl)}/mcp`;
}

/** RFC 8414 authorization server metadata. */
export function authorizationServerMetadata(publicUrl: string): Record<string, unknown> {
  const base = normalizeBase(publicUrl);
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [...OAUTH_SCOPES],
    client_id_metadata_document_supported: true,
    service_documentation: `${base}/docs`,
  };
}

/** RFC 9728 protected resource metadata of `/mcp`. */
export function protectedResourceMetadata(publicUrl: string): Record<string, unknown> {
  const base = normalizeBase(publicUrl);
  return {
    resource: mcpResource(base),
    authorization_servers: [base],
    scopes_supported: [...OAUTH_SCOPES],
    bearer_methods_supported: ["header"],
    resource_name: manifest.title,
    resource_documentation: `${base}/docs`,
  };
}

/** Value of the `WWW-Authenticate` header of a 401 on `/mcp`. */
export function wwwAuthenticate(publicUrl: string, errorCode?: string): string {
  const base = normalizeBase(publicUrl);
  const parts = [`resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`, `scope="${OAUTH_SCOPES.join(" ")}"`];
  if (errorCode) parts.push(`error="${errorCode}"`);
  return `Bearer ${parts.join(", ")}`;
}

const PUBLIC_CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, mcp-protocol-version",
  "access-control-max-age": "600",
};

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
}

function oauthError(e: OAuthError, cors = true): Response {
  return json({ error: e.code, error_description: e.description }, e.status, cors ? PUBLIC_CORS : {});
}

function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
}

function withParams(uri: string, params: Record<string, string | null | undefined>): string {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  return url.toString();
}

function errorPage(title: string, message: string, status = 400): Response {
  const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><body style="font-family:system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><h1>${escape(title)}</h1><p>${escape(message)}</p><p><a href="/">${escape(manifest.title)}</a></p></body></html>`;
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

function parseScopes(raw: string | null | undefined): Scope[] {
  const asked = (raw ?? "").split(/\s+/).filter(Boolean);
  const granted = OAUTH_SCOPES.filter((s) => asked.includes(s));
  return granted.length ? granted : [...OAUTH_SCOPES];
}

async function resolveClient(clientId: string): Promise<ResolvedClient> {
  if (!clientId) throw new OAuthError("invalid_client", "Send client_id.", 401);
  if (isCimdClientId(clientId)) {
    try {
      const doc = await cimd.resolve(clientId);
      return { clientId: doc.clientId, name: doc.name, redirectUris: doc.redirectUris, registration: "cimd" };
    } catch (e) {
      if (e instanceof CimdError) throw new OAuthError("invalid_client", e.message, 401);
      throw e;
    }
  }
  const stored = loadAuth().clients.find((c) => c.clientId === clientId && c.registration === "dcr");
  if (!stored) throw new OAuthError("invalid_client", "Unknown client_id. Register the client first.", 401);
  return { clientId: stored.clientId, name: stored.name, redirectUris: stored.redirectUris, registration: "dcr" };
}

async function readBody(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const data = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    return Object.fromEntries(Object.entries(data ?? {}).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  }
  const text = await request.text();
  return Object.fromEntries(new URLSearchParams(text));
}

// ------------------------------------------------------------------ register

async function register(request: Request, ctx: OAuthRouteContext): Promise<Response> {
  if (registerLimiter.hit(callerOf(request, ctx))) return oauthError(new OAuthError("slow_down", "Too many registrations. Try again in a minute.", 429));
  const input = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!input || typeof input !== "object") return oauthError(new OAuthError("invalid_client_metadata", "Send the client metadata as a JSON object."));
  const uris = input.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > MAX_REDIRECT_URIS || !uris.every(validRedirectUri)) {
    return oauthError(new OAuthError("invalid_redirect_uri", `Send 1 to ${MAX_REDIRECT_URIS} redirect_uris: https, http on localhost, or an app scheme.`));
  }
  const grants = input.grant_types;
  if (grants !== undefined && (!Array.isArray(grants) || grants.some((g) => g !== "authorization_code" && g !== "refresh_token"))) {
    return oauthError(new OAuthError("invalid_client_metadata", "grant_types may hold authorization_code and refresh_token."));
  }
  const rawName = typeof input.client_name === "string" ? input.client_name.trim() : "";
  const client: StoredClient = {
    clientId: `client_${randomSecret(18)}`,
    name: (rawName || "MCP client").slice(0, 120),
    registration: "dcr",
    redirectUris: [...new Set(uris as string[])],
    createdAt: nowIso(),
    lastUsedAt: null,
  };
  mutateAuth((state) => {
    // Unused registrations older than a day are dropped, so open
    // registration cannot grow the vault forever.
    const dayAgo = Date.now() - 86_400_000;
    const used = new Set(state.grants.map((g) => g.clientId));
    state.clients = state.clients.filter((c) => c.registration !== "dcr" || used.has(c.clientId) || Date.parse(c.createdAt) > dayAgo);
    state.clients.push(client);
  });
  return json(
    {
      client_id: client.clientId,
      client_id_issued_at: Math.floor(Date.parse(client.createdAt) / 1000),
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    201,
    PUBLIC_CORS,
  );
}

// ----------------------------------------------------------------- authorize

async function authorizeStart(url: URL, ctx: OAuthRouteContext, request: Request): Promise<Response> {
  if (authorizeLimiter.hit(callerOf(request, ctx))) return errorPage("Too many requests", "Too many authorization requests. Try again in a minute.", 429);
  prune();
  const q = url.searchParams;
  let client: ResolvedClient;
  try {
    client = await resolveClient(q.get("client_id") ?? "");
  } catch (e) {
    if (e instanceof OAuthError) return errorPage("Authorization failed", e.description);
    throw e;
  }
  const presented = q.get("redirect_uri") ?? (client.redirectUris.length === 1 ? client.redirectUris[0]! : "");
  if (!presented || !matchRedirectUri(client.redirectUris, presented)) {
    return errorPage("Authorization failed", "The redirect_uri does not match the ones registered by this client.");
  }
  const state = q.get("state");
  const fail = (code: string, description: string) => redirect(withParams(presented, { error: code, error_description: description, state }));
  if (q.get("response_type") !== "code") return fail("unsupported_response_type", "Use response_type=code.");
  const challenge = q.get("code_challenge") ?? "";
  if (q.get("code_challenge_method") !== "S256" || !isCodeChallenge(challenge)) return fail("invalid_request", "PKCE with code_challenge_method=S256 is required.");
  const resource = q.get("resource");
  const expected = mcpResource(ctx.publicUrl);
  if (resource && normalizeBase(resource) !== expected) return fail("invalid_target", `The resource must be ${expected}.`);
  if (pending.size >= MAX_PENDING_REQUESTS) return errorPage("Too many requests", "Too many pending authorization requests. Try again in a few minutes.", 429);
  const id = randomSecret(18);
  pending.set(id, { id, client, redirectUri: presented, state, codeChallenge: challenge, scopes: parseScopes(q.get("scope")), resource: expected, expiresAt: Date.now() + REQUEST_TTL_MS });
  const user = await ctx.sessionUser(request);
  if (!user) return redirect(`/login?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`);
  return redirect(`/oauth/consent?request_id=${encodeURIComponent(id)}`);
}

function sameOrigin(request: Request, publicUrl: string): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([new URL(publicUrl).origin, new URL(request.url).origin]);
  return allowed.has(origin);
}

async function authorizeRequestInfo(url: URL, ctx: OAuthRouteContext, request: Request): Promise<Response> {
  if (!(await ctx.sessionUser(request))) return json({ error: { code: "unauthenticated", message: "Log in first." } }, 401);
  prune();
  const found = pending.get(url.searchParams.get("request_id") ?? "");
  if (!found) return json({ error: { code: "not_found", message: "This authorization request expired. Start the connection again in the app." } }, 404);
  return json({
    requestId: found.id,
    clientId: found.client.clientId,
    clientName: found.client.name,
    registration: found.client.registration,
    redirectHost: new URL(found.redirectUri).host || found.redirectUri,
    scopes: found.scopes,
    resource: found.resource,
  });
}

async function authorizeDecision(request: Request, ctx: OAuthRouteContext): Promise<Response> {
  const username = await ctx.sessionUser(request);
  if (!username) return json({ error: { code: "unauthenticated", message: "Log in first." } }, 401);
  if (!sameOrigin(request, ctx.publicUrl)) return json({ error: { code: "forbidden", message: "Cross-origin consent is not allowed." } }, 403);
  const body = (await request.json().catch(() => null)) as { request_id?: unknown; approve?: unknown; scopes?: unknown } | null;
  prune();
  const found = typeof body?.request_id === "string" ? pending.get(body.request_id) : undefined;
  if (!found) return json({ error: { code: "not_found", message: "This authorization request expired. Start the connection again in the app." } }, 404);
  pending.delete(found.id);
  if (body?.approve !== true) {
    return json({ redirect: withParams(found.redirectUri, { error: "access_denied", error_description: "The user denied access.", state: found.state }) });
  }
  const chosen = Array.isArray(body.scopes) ? found.scopes.filter((s) => (body.scopes as unknown[]).includes(s)) : found.scopes;
  if (!chosen.length) return json({ error: { code: "invalid", message: "Choose at least one permission." } }, 400);
  const code = randomSecret(32);
  codes.set(code, { clientId: found.client.clientId, redirectUri: found.redirectUri, codeChallenge: found.codeChallenge, scopes: chosen, resource: found.resource, username, client: found.client, expiresAt: Date.now() + CODE_TTL_MS });
  return json({ redirect: withParams(found.redirectUri, { code, state: found.state, iss: normalizeBase(ctx.publicUrl) }) });
}

// --------------------------------------------------------------------- token

interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

function issue(grant: StoredGrant): { access: string; refresh: string } {
  const access = `oat_${randomSecret(32)}`;
  const refresh = `ort_${randomSecret(32)}`;
  const now = Date.now();
  grant.access = grant.access.filter((a) => Date.parse(a.expiresAt) > now);
  grant.access.push({ hash: sha256(access), expiresAt: new Date(now + ACCESS_TOKEN_SECONDS * 1000).toISOString() });
  grant.refreshHash = sha256(refresh);
  grant.expiresAt = new Date(now + REFRESH_TOKEN_DAYS * 86_400_000).toISOString();
  grant.lastUsedAt = nowIso();
  return { access, refresh };
}

function tokenAnswer(grant: StoredGrant, pair: { access: string; refresh: string }): Response {
  const answer: TokenResponse = { access_token: pair.access, token_type: "Bearer", expires_in: ACCESS_TOKEN_SECONDS, refresh_token: pair.refresh, scope: grant.scopes.join(" ") };
  return json(answer, 200, { ...PUBLIC_CORS, pragma: "no-cache" });
}

function exchangeCode(body: Record<string, string>, ctx: OAuthRouteContext): Response {
  prune();
  const issued = codes.get(body.code ?? "");
  if (issued) codes.delete(body.code!);
  if (!issued || issued.expiresAt <= Date.now()) throw new OAuthError("invalid_grant", "The authorization code is invalid or expired.");
  if (issued.clientId !== body.client_id) throw new OAuthError("invalid_grant", "The code was issued to another client.");
  if (body.redirect_uri && body.redirect_uri !== issued.redirectUri) throw new OAuthError("invalid_grant", "The redirect_uri differs from the authorization request.");
  if (!isCodeVerifier(body.code_verifier ?? "") || s256(body.code_verifier!) !== issued.codeChallenge) throw new OAuthError("invalid_grant", "The PKCE code_verifier does not match.");
  if (body.resource && normalizeBase(body.resource) !== mcpResource(ctx.publicUrl)) throw new OAuthError("invalid_target", `The resource must be ${mcpResource(ctx.publicUrl)}.`);
  return mutateAuth((state) => {
    if (!state.users.some((u) => u.username === issued.username)) throw new OAuthError("invalid_grant", "The user who approved this connection no longer exists.");
    const now = nowIso();
    const known = state.clients.find((c) => c.clientId === issued.clientId);
    if (known) known.lastUsedAt = now;
    else state.clients.push({ clientId: issued.client.clientId, name: issued.client.name, registration: issued.client.registration, redirectUris: issued.client.redirectUris, createdAt: now, lastUsedAt: now });
    const grant: StoredGrant = { id: `grant_${randomBytes(6).toString("hex")}`, clientId: issued.clientId, username: issued.username, scopes: issued.scopes, resource: issued.resource, refreshHash: "", retiredRefreshHashes: [], access: [], createdAt: now, lastUsedAt: now, expiresAt: now };
    const pair = issue(grant);
    state.grants.push(grant);
    return tokenAnswer(grant, pair);
  });
}

function refresh(body: Record<string, string>): Response {
  const presented = sha256(body.refresh_token ?? "");
  // A reused refresh token revokes its grant; the removal must be written,
  // so the mutator returns the error instead of throwing it.
  const outcome = mutateAuth((state): Response | OAuthError => {
    const reused = state.grants.find((g) => g.retiredRefreshHashes.includes(presented));
    if (reused) {
      state.grants = state.grants.filter((g) => g.id !== reused.id);
      return new OAuthError("invalid_grant", "This refresh token was already used; the connection was revoked for safety.");
    }
    const grant = state.grants.find((g) => g.refreshHash === presented);
    if (!grant || Date.parse(grant.expiresAt) <= Date.now()) throw new OAuthError("invalid_grant", "The refresh token is invalid or expired.");
    if (grant.clientId !== body.client_id) throw new OAuthError("invalid_grant", "The refresh token belongs to another client.");
    if (body.scope) {
      const narrowed = grant.scopes.filter((s) => body.scope!.split(/\s+/).includes(s));
      if (narrowed.length) grant.scopes = narrowed;
    }
    grant.retiredRefreshHashes = [grant.refreshHash, ...grant.retiredRefreshHashes].slice(0, 10);
    const pair = issue(grant);
    const client = state.clients.find((c) => c.clientId === grant.clientId);
    if (client) client.lastUsedAt = nowIso();
    return tokenAnswer(grant, pair);
  });
  if (outcome instanceof OAuthError) throw outcome;
  return outcome;
}

async function token(request: Request, ctx: OAuthRouteContext): Promise<Response> {
  if (tokenLimiter.hit(callerOf(request, ctx))) return oauthError(new OAuthError("slow_down", "Too many token requests. Try again in a minute.", 429));
  const body = await readBody(request);
  try {
    if (body.grant_type === "authorization_code") return exchangeCode(body, ctx);
    if (body.grant_type === "refresh_token") return refresh(body);
    throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
  } catch (e) {
    if (e instanceof OAuthError) return oauthError(e);
    throw e;
  }
}

async function revoke(request: Request): Promise<Response> {
  const body = await readBody(request);
  const hash = sha256(body.token ?? "");
  mutateAuth((state) => {
    const before = JSON.stringify(state.grants);
    state.grants = state.grants.filter((g) => g.refreshHash !== hash);
    for (const grant of state.grants) grant.access = grant.access.filter((a) => a.hash !== hash);
    return JSON.stringify(state.grants) !== before;
  });
  return new Response(null, { status: 200, headers: { ...PUBLIC_CORS, "cache-control": "no-store" } });
}

// -------------------------------------------------------------------- routes

/** Route handler of every OAuth endpoint and discovery document. */
export function oauthRoutes(ctx: OAuthRouteContext): RouteHandler {
  return async (request, url) => {
    const path = url.pathname;
    const method = request.method;
    const isDiscovery = path.startsWith("/.well-known/oauth-") || path.startsWith("/.well-known/openid-configuration");
    const isPublicEndpoint = path === "/oauth/register" || path === "/oauth/token" || path === "/oauth/revoke";
    if (method === "OPTIONS" && (isDiscovery || isPublicEndpoint)) return new Response(null, { status: 204, headers: PUBLIC_CORS });
    if (method === "GET" && (path === "/.well-known/oauth-authorization-server" || path.startsWith("/.well-known/oauth-authorization-server/") || path === "/.well-known/openid-configuration" || path.startsWith("/.well-known/openid-configuration/"))) {
      return json(authorizationServerMetadata(ctx.publicUrl), 200, PUBLIC_CORS);
    }
    if (method === "GET" && (path === "/.well-known/oauth-protected-resource" || path.startsWith("/.well-known/oauth-protected-resource/"))) {
      return json(protectedResourceMetadata(ctx.publicUrl), 200, PUBLIC_CORS);
    }
    if (path === "/oauth/register" && method === "POST") return register(request, ctx);
    if (path === "/oauth/authorize" && method === "GET") return authorizeStart(url, ctx, request);
    if (path === "/oauth/authorize" && method === "POST") return authorizeDecision(request, ctx);
    if (path === "/oauth/authorize/request" && method === "GET") return authorizeRequestInfo(url, ctx, request);
    if (path === "/oauth/token" && method === "POST") return token(request, ctx);
    if (path === "/oauth/revoke" && method === "POST") return revoke(request);
    return null;
  };
}

// ------------------------------------------------------- bearer and listing

/** Checks an OAuth access token for `resource`, returning the principal or why it was refused. */
export function checkAccessToken(
  plain: string,
  resource: string,
): { principal: Principal; reason: null } | { principal: null; reason: "unknown" | "expired" | "wrong_resource" } {
  if (!plain.startsWith("oat_")) return { principal: null, reason: "unknown" };
  const hash = sha256(plain);
  const now = Date.now();
  const state = loadAuth();
  let grant: StoredGrant | undefined;
  let access: { hash: string; expiresAt: string } | undefined;
  for (const g of state.grants) {
    const found = g.access.find((a) => a.hash === hash);
    if (found) {
      grant = g;
      access = found;
      break;
    }
  }
  if (!grant || !access) return { principal: null, reason: "unknown" };
  // The wrong URL comes first: renewing the token would not fix it.
  if (resource && grant.resource !== normalizeBase(resource)) return { principal: null, reason: "wrong_resource" };
  if (Date.parse(access.expiresAt) <= now) return { principal: null, reason: "expired" };
  const client = state.clients.find((c) => c.clientId === grant.clientId);
  if (Date.now() - Date.parse(grant.lastUsedAt) > LAST_USED_RESOLUTION_MS) {
    try {
      mutateAuth((s) => {
        const stored = s.grants.find((g) => g.id === grant.id);
        if (stored) stored.lastUsedAt = nowIso();
      });
    } catch {
      // Recording the last use never blocks a valid request.
    }
  }
  return {
    principal: { kind: "oauth", subject: grant.clientId, label: client?.name ?? grant.clientId, scopes: grant.scopes, resource: grant.resource },
    reason: null,
  };
}

/** Principal of a valid OAuth access token for `resource`, or null. */
export function matchAccessToken(plain: string, resource: string): Principal | null {
  return checkAccessToken(plain, resource).principal;
}

/** Lists the OAuth clients with their connection state. */
export function listOAuthClients(): OAuthClientInfo[] {
  const state = loadAuth();
  const now = Date.now();
  return state.clients
    .map((client) => {
      const grants = state.grants.filter((g) => g.clientId === client.clientId);
      const live = grants.filter((g) => Date.parse(g.expiresAt) > now);
      const scopes = [...new Set(live.flatMap((g) => g.scopes))] as Scope[];
      const last = [client.lastUsedAt, ...grants.map((g) => g.lastUsedAt)].filter(Boolean).sort().pop() ?? null;
      return { clientId: client.clientId, name: client.name, registration: client.registration, redirectUris: client.redirectUris, scopes, createdAt: client.createdAt, lastUsedAt: last, connected: live.length > 0 };
    })
    .filter((c) => c.connected || c.registration === "dcr")
    .sort((a, b) => (b.lastUsedAt ?? b.createdAt).localeCompare(a.lastUsedAt ?? a.createdAt));
}

/** Revokes every grant of a client and forgets it. Returns false when unknown. */
export function revokeOAuthClient(clientId: string): boolean {
  return mutateAuth((state) => {
    const before = state.clients.length + state.grants.length;
    state.grants = state.grants.filter((g) => g.clientId !== clientId);
    state.clients = state.clients.filter((c) => c.clientId !== clientId);
    return state.clients.length + state.grants.length !== before;
  });
}

/** Clears the in-memory requests, codes and limits (tests). */
export function resetOAuthMemory(): void {
  for (const limiter of [tokenLimiter, registerLimiter, authorizeLimiter]) limiter.clear();
  pending.clear();
  codes.clear();
}

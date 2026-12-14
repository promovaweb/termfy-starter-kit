/**
 * Who is calling (spec 1.0.0-web-mode). `/api/v1` accepts the web session
 * cookie (every scope, writes guarded against CSRF) or an API token
 * (`Authorization: Bearer`). OAuth access tokens are meant for `/mcp` and
 * are refused here.
 */
import { manifest } from "../app/manifest.ts";
import { authenticateBearer, hasScope, readSession, SCOPES, type Principal, type Scope } from "../auth/index.ts";
import { assertSameOrigin, HttpError, readCookies, type ServerContext } from "./http.ts";

/** Name of the session cookie. */
export const SESSION_COOKIE = `${manifest.bin.replace(/[^a-z0-9]/gi, "_")}_session`;

/** Username of the session cookie of the request, or null. */
export function sessionUser(request: Request): string | null {
  const value = readCookies(request)[SESSION_COOKIE];
  return value ? readSession(value) : null;
}

/** Principal of the request, or null when anonymous. */
export async function principalOf(request: Request, ctx: ServerContext): Promise<Principal | null> {
  if (request.headers.has("authorization")) {
    const principal = await authenticateBearer(request.headers.get("authorization"), ctx.mcpUrl);
    if (!principal) throw new HttpError(401, "unauthenticated", "The bearer token is invalid, expired or revoked.");
    if (principal.kind === "oauth") throw new HttpError(403, "forbidden", "OAuth tokens are accepted on /mcp only. Use an API token for /api/v1.");
    return principal;
  }
  const username = sessionUser(request);
  return username ? { kind: "session", subject: username, label: username, scopes: [...SCOPES] } : null;
}

/**
 * Requires a principal holding `scope`. Cookie sessions writing data must
 * come from the same origin (CSRF guard).
 */
export async function requireScope(request: Request, ctx: ServerContext, scope: Scope): Promise<Principal> {
  const principal = await principalOf(request, ctx);
  if (!principal) throw new HttpError(401, "unauthenticated", "Log in or send an API token.");
  if (!hasScope(principal, scope)) throw new HttpError(403, "forbidden", `This action needs the "${scope}" scope.`);
  if (principal.kind === "session" && request.method !== "GET" && request.method !== "HEAD") assertSameOrigin(request, ctx);
  return principal;
}

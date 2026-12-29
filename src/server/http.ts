/**
 * HTTP helpers of the web mode (spec 1.0.0-web-mode): the server context,
 * JSON answers, the `ApiErrorBody` error shape, request body validation
 * with zod, cookies, security headers and CORS.
 */
import { z } from "zod";
import { AppError } from "../app/errors.ts";
import { ExitCode } from "../app/exit-codes.ts";
import type { BearerFailureReason } from "../auth/index.ts";
import { normalizePublicUrl } from "../config/settings.ts";
import type { ApiErrorBody } from "./api-types.ts";

/** Facts about the running server shared by every route. */
export interface ServerContext {
  host: string;
  port: number;
  /** Public base URL without a trailing slash. */
  publicUrl: string;
  /** `<publicUrl>/mcp`, the OAuth resource. */
  mcpUrl: string;
  /** True when `--public-url` was passed to `serve` and overrides `settings.toml`. */
  publicUrlLocked: boolean;
  /** Origins allowed by CORS besides the public URL. */
  allowedOrigins: Set<string>;
  trustProxy: boolean;
  startedAt: string;
  /** True when the public URL is https (cookies get `Secure`). */
  secure: boolean;
}

/** Computes the local fallback base URL for a host and port. */
export function localBaseUrl(host: string, port: number): string {
  const shownHost = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
  return `http://${shownHost.includes(":") ? `[${shownHost}]` : shownHost}:${port}`;
}

/** Updates `publicUrl`, `mcpUrl` and `secure` on a running server context. */
export function applyPublicUrl(ctx: ServerContext, configured: string): void {
  const normalized = normalizePublicUrl(configured);
  const next = normalized || localBaseUrl(ctx.host, ctx.port);
  ctx.publicUrl = next;
  ctx.mcpUrl = `${next}/mcp`;
  ctx.secure = next.startsWith("https://");
}

const authFailureReasons = new WeakMap<Request, BearerFailureReason>();

/** Records the log-only reason why a request failed authentication. */
export function setAuthFailure(request: Request, reason: BearerFailureReason): void {
  authFailureReasons.set(request, reason);
}

/** Reads the log-only authentication failure reason for a request. */
export function getAuthFailure(request: Request): BearerFailureReason | undefined {
  return authFailureReasons.get(request);
}

/** Error raised by a route; becomes an `ApiErrorBody` answer. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: Array<{ path: string; message: string }>,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Content Security Policy of every answer: only the server's own assets. */
export const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

/** Security headers added to every answer that does not set them. */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "content-security-policy": CSP,
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "cross-origin-opener-policy": "same-origin",
});

/** Adds the security headers without replacing existing ones. */
export function secure(response: Response): Response {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) if (!response.headers.has(key)) response.headers.set(key, value);
  return response;
}

/** JSON answer with `cache-control: no-store`. */
export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}

/** Empty 204 answer. */
export function noContent(headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 204, headers });
}

const APP_ERROR_STATUS: Partial<Record<number, number>> = {
  [ExitCode.USAGE]: 400,
  [ExitCode.CONFIG]: 400,
  [ExitCode.CREDENTIALS]: 500,
  [ExitCode.NOT_FOUND]: 404,
  [ExitCode.AUTH]: 401,
  [ExitCode.PERMISSION]: 500,
};

/** Converts any thrown value into an `ApiErrorBody` answer. */
export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) {
    const body: ApiErrorBody = { error: { code: e.code, message: e.message, ...(e.issues ? { issues: e.issues } : {}) } };
    return json(body, e.status, e.headers);
  }
  if (e instanceof AppError) {
    const status = APP_ERROR_STATUS[e.code] ?? 500;
    const code = status === 404 ? "not_found" : status === 400 ? "invalid" : status === 401 ? "unauthenticated" : "internal";
    return json({ error: { code, message: e.message } } satisfies ApiErrorBody, status);
  }
  process.stderr.write(`server error: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`);
  return json({ error: { code: "internal", message: "Unexpected server error." } } satisfies ApiErrorBody, 500);
}

/** Reads and validates a JSON body; 400 with issues when invalid. */
export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let data: unknown;
  try {
    data = await request.json();
  } catch {
    throw new HttpError(400, "invalid", "Send a JSON body.");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new HttpError(400, "invalid", "The request body is invalid.", parsed.error.issues.map((i) => ({ path: `/${i.path.join("/")}`, message: i.message })));
  }
  return parsed.data;
}

/** Parses the `Cookie` header. */
export function readCookies(request: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    try {
      out[name] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      // A malformed cookie is ignored.
    }
  }
  return out;
}

/** Builds a `Set-Cookie` value. */
export function serializeCookie(name: string, value: string, options: { maxAge: number; secure: boolean }): string {
  return [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${options.maxAge}`, ...(options.secure ? ["Secure"] : [])].join("; ");
}

/** True for loopback and private-network addresses, where a reverse proxy lives. */
function isLocalNetwork(address: string): boolean {
  const plain = address.replace(/^::ffff:/i, "").toLowerCase();
  if (plain === "::1" || /^f[cd][0-9a-f]{2}:/.test(plain)) return true;
  return /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(plain);
}

/**
 * Address of the caller, used by the attempt limits. `X-Forwarded-For` counts
 * only with `server.trust_proxy` and a proxy on this machine or on a private
 * network, and only its last item: the proxy writes that one, the caller can
 * invent the others.
 */
export function clientAddress(request: Request, ctx: ServerContext, socketAddress: string | null): string {
  if (ctx.trustProxy && socketAddress && isLocalNetwork(socketAddress)) {
    const forwarded = request.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
    if (forwarded) return forwarded;
  }
  return socketAddress ?? "unknown";
}

/** CORS headers for an allowed origin, or none. */
export function corsHeaders(request: Request, ctx: ServerContext): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin) return {};
  const allowed = origin === new URL(ctx.publicUrl).origin || ctx.allowedOrigins.has(origin);
  if (!allowed) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id",
    "access-control-expose-headers": "WWW-Authenticate, Mcp-Session-Id, MCP-Protocol-Version",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

/**
 * CSRF guard of cookie-authenticated writes: the `Origin` header must be
 * the public URL or the address the browser used.
 */
export function assertSameOrigin(request: Request, ctx: ServerContext): void {
  const origin = request.headers.get("origin");
  const allowed = new Set([new URL(ctx.publicUrl).origin, new URL(request.url).origin]);
  if (!origin || !allowed.has(origin)) throw new HttpError(403, "forbidden", "Cross-origin requests cannot change data with a browser session.");
}

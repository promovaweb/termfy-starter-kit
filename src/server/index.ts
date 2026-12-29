/**
 * Web server of the fourth mode (spec 1.0.0-web-mode), started by
 * `<bin> serve`.
 *
 * Routing order: CORS preflight, `/healthz`, the OAuth endpoints and
 * discovery documents (`src/auth/`), `/mcp` (Streamable HTTP), `/api/v1`
 * and finally the web app: the embedded build or, in development, the HTML
 * import bundled by Bun. Every answer gets the security headers; the access
 * log goes to stderr with method, path, status and time, never query
 * strings, cookies or tokens.
 */
import { statSync } from "node:fs";
import { manifest } from "../app/manifest.ts";
import { error } from "../app/errors.ts";
import { oauthRoutes } from "../auth/index.ts";
import { paths } from "../config/paths.ts";
import { defaultServerPort, getPath, normalizePublicUrl, readSettings } from "../config/settings.ts";
import { handleApi } from "./api.ts";
import { applyPublicUrl, clientAddress, corsHeaders, errorResponse, getAuthFailure, json, localBaseUrl, secure, type ServerContext } from "./http.ts";
import { handleMcp } from "./mcp-http.ts";
import { sessionUser } from "./principal.ts";
import { isEmbeddedWeb, serveEmbeddedAsset, serveEmbeddedIndex, type EmbeddedWeb } from "./web.ts";

/** Options of `startServer`; absent values come from `settings.toml`. */
export interface ServerOptions {
  host?: string;
  port?: number;
  publicUrl?: string;
  /** Web app to serve; defaults to `assets.ts` (loaded lazily). */
  web?: EmbeddedWeb | Bun.HTMLBundle | null;
  /** Write the access log to stderr (default true), or pass a custom writer. */
  log?: boolean | ((line: string) => void);
}

/** A running server. */
export interface RunningServer {
  ctx: ServerContext;
  server: Bun.Server<undefined>;
  stop(): Promise<void>;
}

/** Builds the server context from settings and overrides. */
export function serverContext(options: ServerOptions = {}): ServerContext {
  const settings = readSettings();
  const host = options.host ?? String(getPath(settings, "server.host") ?? "127.0.0.1");
  const port = options.port ?? Number(getPath(settings, "server.port") ?? defaultServerPort());
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw error.server(`Invalid port: ${port}.`);
  const hasFlag = options.publicUrl !== undefined;
  const configured = hasFlag ? options.publicUrl! : String(getPath(settings, "server.public_url") ?? "");
  let normalized: string;
  try {
    normalized = normalizePublicUrl(configured);
  } catch (e) {
    throw error.server(e instanceof Error ? e.message : `Invalid public URL: ${configured}.`);
  }
  const publicUrlLocked = hasFlag && normalized !== "";
  const publicUrl = normalized || localBaseUrl(host, port);
  const origins = String(getPath(settings, "server.allowed_origins") ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return {
    host,
    port,
    publicUrl,
    mcpUrl: `${publicUrl}/mcp`,
    publicUrlLocked,
    allowedOrigins: new Set(origins),
    trustProxy: getPath(settings, "server.trust_proxy") === true,
    startedAt: new Date().toISOString(),
    secure: publicUrl.startsWith("https://"),
  };
}

/** Client route of the web app that renders the OAuth consent. */
const CONSENT_PATH = "/oauth/consent";

function isBackendPath(path: string): boolean {
  return path === "/healthz" || path === "/mcp" || path.startsWith("/mcp/") || path.startsWith("/api/") || path === "/api" || (path.startsWith("/oauth/") && path !== CONSENT_PATH) || path.startsWith("/.well-known/");
}

function settingsSignature(): string {
  try {
    const stat = statSync(paths.settings());
    return `${stat.ino}:${stat.mtimeMs}:${stat.ctimeMs}:${stat.size}`;
  } catch {
    return "missing";
  }
}

/** Builds the request handler of the backend routes. */
export function createHandler(ctx: ServerContext, web: EmbeddedWeb | null, log: boolean | ((line: string) => void)) {
  let lastSettingsSig = settingsSignature();
  const syncPublicUrl = () => {
    if (ctx.publicUrlLocked) return;
    const sig = settingsSignature();
    if (sig === lastSettingsSig) return;
    lastSettingsSig = sig;
    try {
      const configured = String(getPath(readSettings(), "server.public_url") ?? "");
      applyPublicUrl(ctx, configured);
    } catch {
      // Keep the last valid public URL if the file has an invalid edit.
    }
  };

  // A getter, so the routes see live updates and the final port when port 0 picks one.
  const addresses = new WeakMap<Request, string>();
  const oauth = oauthRoutes({
    get publicUrl() {
      return ctx.publicUrl;
    },
    sessionUser: async (request) => sessionUser(request),
    clientAddress: (request) => addresses.get(request) ?? "unknown",
  });
  return async (request: Request, server: Bun.Server<undefined>): Promise<Response> => {
    syncPublicUrl();
    const started = performance.now();
    const url = new URL(request.url);
    const address = clientAddress(request, ctx, server.requestIP(request)?.address ?? null);
    addresses.set(request, address);
    let response: Response;
    try {
      response =
        (url.pathname === "/healthz" ? json({ ok: true, name: manifest.bin, version: manifest.version }) : null) ??
        (await oauth(request, url)) ??
        (await handleMcp(request, url, ctx)) ??
        (await handleApi(request, url, ctx, address)) ??
        (request.method === "OPTIONS" ? new Response(null, { status: 204, headers: corsHeaders(request, ctx) }) : null) ??
        (web && !isBackendPath(url.pathname) && (request.method === "GET" || request.method === "HEAD")
          ? (serveEmbeddedAsset(web, request, url.pathname) ?? serveEmbeddedIndex(web, request))
          : json({ error: { code: "not_found", message: `No route for ${request.method} ${url.pathname}.` } }, 404));
    } catch (e) {
      response = errorResponse(e);
    }
    secure(response);
    if (log) {
      const reason = response.status === 401 ? getAuthFailure(request) : undefined;
      const line = `${new Date().toISOString()} ${request.method} ${url.pathname} ${response.status} ${Math.round(performance.now() - started)}ms${reason ? ` auth=${reason}` : ""}\n`;
      if (typeof log === "function") log(line);
      else process.stderr.write(line);
    }
    return response;
  };
}

/** Starts the web server. Port conflicts and invalid addresses exit with SERVER. */
export async function startServer(options: ServerOptions = {}): Promise<RunningServer> {
  const ctx = serverContext(options);
  const web = options.web === undefined ? (await import("./assets.ts")).webIndex : options.web;
  const embedded = web && isEmbeddedWeb(web) ? web : null;
  const handler = createHandler(ctx, embedded, options.log ?? true);
  let server: Bun.Server<undefined>;
  try {
    if (web && !embedded) {
      // Development: Bun bundles src/web/index.html on the fly; backend
      // paths go to the handler, every other path to the React app.
      const backend = (request: Request, s: Bun.Server<undefined>) => handler(request, s);
      server = Bun.serve({
        hostname: ctx.host,
        port: ctx.port,
        development: { hmr: true, console: false },
        routes: { "/healthz": backend, "/mcp": backend, "/mcp/*": backend, "/api/*": backend, "/oauth/*": backend, [CONSENT_PATH]: web as Bun.HTMLBundle, "/.well-known/*": backend, "/*": web as Bun.HTMLBundle },
        fetch: handler,
      });
    } else {
      server = Bun.serve({ hostname: ctx.host, port: ctx.port, development: false, fetch: handler });
    }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "EADDRINUSE") throw error.server(`Port ${ctx.port} is already in use. Pick another with --port or "config set server.port".`, { port: ctx.port });
    throw error.server(`Could not start the server on ${ctx.host}:${ctx.port}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (ctx.port === 0) {
    ctx.port = server.port ?? 0;
    if (!ctx.publicUrlLocked && !String(getPath(readSettings(), "server.public_url") ?? "").trim()) {
      applyPublicUrl(ctx, "");
    }
  }
  return { ctx, server, stop: async () => void (await server.stop(true)) };
}

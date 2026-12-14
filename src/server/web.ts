/**
 * Serving of the embedded web build (spec 1.0.0-web-mode, adapted from Mcpfy).
 *
 * `createEmbeddedWeb` takes the gzipped files produced by the
 * `web-embed.ts` macro and `serveEmbeddedAsset` / `serveEmbeddedIndex`
 * answer the requests that are not API, MCP or OAuth:
 *
 * - files under `/assets/` carry a content hash in their name and go out
 *   with `cache-control: public, max-age=31536000, immutable`; a missing
 *   asset is a 404 (never the HTML page, which a browser would try to run
 *   as a script);
 * - `index.html` goes out with `cache-control: no-store` and is the
 *   fallback of every client route, so the React router owns navigation;
 * - bodies stay gzipped when the client accepts it (`content-encoding:
 *   gzip`), otherwise they are inflated once and kept;
 * - the security headers are the API ones (`secure`); the page's Content
 *   Security Policy adds the SHA-256 hash of each inline script of
 *   `index.html` (the theme bootstrap), so `script-src` stays without
 *   `'unsafe-inline'`.
 */
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { CSP, secure } from "./http.ts";

/** One embedded file. */
export interface EmbeddedFile {
  path: string;
  contentType: string;
  gzip: Uint8Array;
  etag: string;
  /** Inflated body, filled on first use. */
  raw?: Uint8Array;
}

/** The embedded web build. */
export interface EmbeddedWeb {
  kind: "embedded";
  files: Map<string, EmbeddedFile>;
  index: EmbeddedFile;
  /** CSP of `index.html`, with the hashes of its inline scripts. */
  indexCsp: string;
}

/** Cache policy of hashed assets. */
export const IMMUTABLE = "public, max-age=31536000, immutable";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  txt: "text/plain; charset=utf-8",
  webmanifest: "application/manifest+json",
  wasm: "application/wasm",
};

/** Content type by file extension. */
export function contentTypeOf(path: string): string {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return TYPES[ext] ?? "application/octet-stream";
}

function raw(file: EmbeddedFile): Uint8Array {
  file.raw ??= new Uint8Array(gunzipSync(file.gzip));
  return file.raw;
}

/** CSP of the page: the API policy plus `'sha256-…'` for each inline `<script>` of `html`. */
export function cspWithInlineScripts(html: string): string {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc\s*=/i.test(match[1] ?? "")) continue;
    hashes.push(`'sha256-${createHash("sha256").update(match[2] ?? "").digest("base64")}'`);
  }
  return hashes.length ? CSP.replace("script-src 'self'", `script-src 'self' ${hashes.join(" ")}`) : CSP;
}

/**
 * Builds the embedded web from `{ "/<path>": "<base64 of gzip>" }`; returns
 * null without an `/index.html`.
 */
export function createEmbeddedWeb(encoded: Record<string, string>): EmbeddedWeb | null {
  const files = new Map<string, EmbeddedFile>();
  for (const [path, data] of Object.entries(encoded)) {
    const gzip = new Uint8Array(Buffer.from(data, "base64"));
    files.set(path, { path, contentType: contentTypeOf(path), gzip, etag: `"${createHash("sha256").update(gzip).digest("base64url").slice(0, 22)}"` });
  }
  const index = files.get("/index.html");
  if (!index) return null;
  return { kind: "embedded", files, index, indexCsp: cspWithInlineScripts(new TextDecoder().decode(raw(index))) };
}

/** True for a value built by `createEmbeddedWeb`. */
export function isEmbeddedWeb(value: unknown): value is EmbeddedWeb {
  return typeof value === "object" && value !== null && (value as { kind?: unknown }).kind === "embedded";
}

function fileResponse(request: Request, file: EmbeddedFile, headers: Record<string, string>): Response {
  const common: Record<string, string> = { "content-type": file.contentType, etag: file.etag, vary: "accept-encoding", ...headers };
  if (request.headers.get("if-none-match") === file.etag) return secure(new Response(null, { status: 304, headers: common }));
  const gzip = /\bgzip\b/i.test(request.headers.get("accept-encoding") ?? "");
  const bytes = gzip ? file.gzip : raw(file);
  const out: Record<string, string> = { ...common, "content-length": String(bytes.byteLength) };
  if (gzip) out["content-encoding"] = "gzip";
  return secure(new Response(request.method === "HEAD" ? null : (bytes as unknown as ConstructorParameters<typeof Response>[0]), { status: 200, headers: out }));
}

/**
 * Answers a GET or HEAD for an embedded file other than the page: the
 * asset, a 404 for a missing `/assets/*`, or null when the path is not a
 * file (the caller then applies the setup rules and the page fallback).
 */
export function serveEmbeddedAsset(web: EmbeddedWeb, request: Request, path: string): Response | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (path === "/index.html") return serveEmbeddedIndex(web, request);
  const file = web.files.get(path);
  if (file) return fileResponse(request, file, { "cache-control": path.startsWith("/assets/") ? IMMUTABLE : "no-cache" });
  if (path.startsWith("/assets/")) return secure(new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }));
  return null;
}

/**
 * Answers the page (`index.html`) for a client route, never cached. With
 * `noscript` (trusted HTML built by the server), the content of the
 * page's `<noscript>` is replaced, so a route can offer its own way out
 * without JavaScript (the OAuth consent links to the HTML form).
 */
export function serveEmbeddedIndex(web: EmbeddedWeb, request: Request, noscript?: string): Response {
  const headers = { "cache-control": "no-store", "content-security-policy": web.indexCsp };
  if (noscript === undefined) return fileResponse(request, web.index, headers);
  const page = new TextDecoder().decode(raw(web.index)).replace(/<noscript>[\s\S]*?<\/noscript>/i, () => `<noscript>${noscript}</noscript>`);
  return secure(new Response(request.method === "HEAD" ? null : page, { status: 200, headers: { ...headers, "content-type": web.index.contentType } }));
}

/** Escapes text for HTML content and attributes. */
export function escapeHtmlText(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

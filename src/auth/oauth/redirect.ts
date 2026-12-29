/**
 * Redirect URI rules of the OAuth server (spec 1.0.0-web-mode, adapted from Mcpfy).
 *
 * Accepted at registration: HTTPS, HTTP on a loopback host (`localhost`,
 * `127.0.0.1`, `[::1]`) or a private app scheme (`com.example.app:`);
 * never `javascript:`, `data:`, `file:`, `vbscript:` or `blob:`, and never
 * with a fragment.
 *
 * Matching at authorization: exact string comparison, except loopback
 * URIs, which match with any port (RFC 8252 section 7.3). Native clients
 * such as Claude Code and Codex register `http://localhost/callback` or
 * `http://127.0.0.1:<port>/callback` and pick a free port on each run.
 */

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const FORBIDDEN_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:"]);

/** Checks one redirect URI: https, http on loopback, or a private app scheme. */
export function validRedirectUri(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.hash || value.includes("#")) return false;
  if ((url.protocol === "https:" || url.protocol === "http:") && (url.username || url.password)) return false;
  if (url.protocol === "https:") return true;
  if (url.protocol === "http:") return LOOPBACK.has(url.hostname);
  return !FORBIDDEN_SCHEMES.has(url.protocol) && /^[a-z][a-z0-9+.-]*:$/.test(url.protocol);
}

/** True for an `http:` URI on a loopback host. */
export function isLoopbackRedirect(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK.has(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Matches a presented redirect URI against the registered ones. Loopback
 * URIs match with any port (RFC 8252 section 7.3); others match exactly.
 */
export function matchRedirectUri(registered: string[], presented: string): boolean {
  if (registered.includes(presented)) return true;
  if (presented.includes("#")) return false;
  let p: URL;
  try {
    p = new URL(presented);
  } catch {
    return false;
  }
  if (p.protocol !== "http:" || !LOOPBACK.has(p.hostname) || p.hash || p.username || p.password) return false;
  return registered.some((r) => {
    try {
      const u = new URL(r);
      return u.protocol === "http:" && u.hostname === p.hostname && u.pathname === p.pathname && u.search === p.search;
    } catch {
      return false;
    }
  });
}

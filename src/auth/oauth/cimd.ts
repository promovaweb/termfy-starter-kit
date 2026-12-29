/**
 * Client ID Metadata Documents (spec 1.0.0-web-mode, adapted from Mcpfy; draft-ietf-oauth-client-id-metadata-document,
 * adopted by the MCP authorization spec 2025-11-25). A client whose
 * `client_id` is an HTTPS URL is not registered: the authorization server
 * fetches the JSON document at that URL and treats it as the client's
 * registration. ChatGPT (`https://chatgpt.com/oauth/client.json`) and
 * Claude Code (`https://claude.ai/oauth/claude-code-client-metadata`) use it.
 *
 * Rules applied here:
 * - the URL is HTTPS, with a path other than `/`, no credentials, no
 *   fragment, no dot segments and at most 2048 characters;
 * - hosts that point inside the network are refused before any request
 *   (`localhost`, `*.local`, `*.internal`, loopback, private, link-local
 *   and unique-local IP literals), redirects are not followed, the request
 *   times out after 5 seconds and the body is capped at 5 KiB;
 * - the document must be a JSON object whose `client_id` equals the URL,
 *   with `client_name` and 1 to 10 valid `redirect_uris`;
 * - `token_endpoint_auth_method` must be absent, `none` or
 *   `private_key_jwt`; the server does not verify client assertions, so a
 *   CIMD client is always treated as a public client protected by PKCE and
 *   by the exact redirect URI match;
 * - documents are cached by URL for the `Cache-Control: max-age` of the
 *   answer (clamped between 1 minute and 24 hours, 1 hour by default); a
 *   cached document stays usable for 7 days when a refresh fails, so a
 *   refresh token keeps working through a short outage; failures are cached
 *   for 1 minute; the cache holds at most 500 documents.
 *
 * Before the request, the host name is resolved and every address it
 * returns must be public (the same IP rules); a name that resolves inside
 * the network is refused. The fetch resolves the name again, so egress
 * filtering at the network remains the complete defense against DNS
 * rebinding.
 */
import { lookup as dnsLookup } from "node:dns/promises";
import { validRedirectUri } from "./redirect.ts";

/** Resolves a host name to all its addresses (replaceable by tests). */
export type CimdLookup = (hostname: string) => Promise<readonly string[]>;

const systemLookup: CimdLookup = async (hostname) => (await dnsLookup(hostname, { all: true })).map((entry) => entry.address);

/** Largest document accepted, in bytes. */
export const CIMD_MAX_BYTES = 5 * 1024;
/** Request timeout, in milliseconds. */
export const CIMD_TIMEOUT_MS = 5000;
const DEFAULT_TTL_MS = 3600_000;
const MIN_TTL_MS = 60_000;
const MAX_TTL_MS = 86_400_000;
const STALE_MS = 7 * 86_400_000;
const NEGATIVE_TTL_MS = 60_000;
const MAX_ENTRIES = 500;
const MAX_REDIRECTS = 10;

/** Client described by a metadata document. */
export interface CimdClient {
  clientId: string;
  /** `client_name` followed by the host that serves the document. */
  name: string;
  redirectUris: string[];
  /** Method declared by the document (informational; always handled as public). */
  declaredAuthMethod: string;
  logoUri: string | null;
  clientUri: string | null;
}

/** Why a metadata document was refused; the message is safe to show. */
export class CimdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CimdError";
  }
}

function isPrivateIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || (b === 0 && Number(m[3]) === 0))) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

/**
 * True for an IPv6 literal outside the public unicast range (2000::/3), or in
 * a range that tunnels to IPv4 (Teredo 2001::/32, 6to4 2002::/16).
 */
function isInternalIpv6(literal: string): boolean {
  let canonical: string;
  try {
    canonical = new URL(`http://[${literal.replace(/%.*$/, "")}]/`).hostname.slice(1, -1);
  } catch {
    return true;
  }
  if (!/^[23][0-9a-f]{3}:/.test(canonical)) return true;
  return canonical.startsWith("2002:") || canonical.startsWith("2001:db8:") || /^2001:(:|0:)/.test(canonical);
}

/** True for host names and IP literals that point inside the network. */
export function isInternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan") || host.endsWith(".home.arpa")) return true;
  if (/^\d+$/.test(host)) return true; // decimal IPv4 forms
  if (isPrivateIpv4(host)) return true;
  return host.startsWith("[") && isInternalIpv6(host.slice(1, -1));
}

/** True when `value` has the shape of a metadata document client id (HTTPS URL with a path). */
export function isCimdClientId(value: string): boolean {
  if (!value.startsWith("https://") || value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hash || value.includes("#")) return false;
  if (!url.pathname || url.pathname === "/") return false;
  // The parser resolves dot segments and normalises case: the URL must already be canonical.
  return url.href === value;
}

function ttlOf(response: Response): number {
  const header = response.headers.get("cache-control") ?? "";
  if (/no-store|no-cache/i.test(header)) return MIN_TTL_MS;
  const m = /max-age=(\d+)/i.exec(header);
  if (!m) return DEFAULT_TTL_MS;
  return Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, Number(m[1]) * 1000));
}

async function readCapped(response: Response): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > CIMD_MAX_BYTES) throw new CimdError("The client metadata document is larger than 5 KiB.");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > CIMD_MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new CimdError("The client metadata document is larger than 5 KiB.");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Validates a parsed metadata document against its URL. */
export function parseCimdDocument(url: string, value: unknown): CimdClient {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new CimdError("The client metadata document is not a JSON object.");
  const doc = value as Record<string, unknown>;
  if (doc.client_id !== url) throw new CimdError("The client_id of the metadata document does not match its URL.");
  const rawName = typeof doc.client_name === "string" ? doc.client_name.trim() : "";
  if (!rawName) throw new CimdError("The client metadata document has no client_name.");
  const uris = doc.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > MAX_REDIRECTS || !uris.every(validRedirectUri)) throw new CimdError("The client metadata document needs 1 to 10 valid redirect_uris.");
  const method = doc.token_endpoint_auth_method === undefined ? "none" : doc.token_endpoint_auth_method;
  if (method !== "none" && method !== "private_key_jwt") throw new CimdError("A client metadata document must use token_endpoint_auth_method none or private_key_jwt.");
  if (doc.client_secret !== undefined || doc.client_secret_expires_at !== undefined) throw new CimdError("A client metadata document must not carry a client secret.");
  const grants = doc.grant_types;
  if (grants !== undefined && (!Array.isArray(grants) || !grants.includes("authorization_code"))) throw new CimdError("The client metadata document must allow the authorization_code grant.");
  const types = doc.response_types;
  if (types !== undefined && (!Array.isArray(types) || !types.includes("code"))) throw new CimdError("The client metadata document must allow response_type code.");
  const host = new URL(url).host;
  const https = (v: unknown) => (typeof v === "string" && v.startsWith("https://") && v.length <= 2000 ? v : null);
  return {
    clientId: url,
    name: `${rawName.slice(0, 80)} (${host})`.slice(0, 120),
    redirectUris: [...new Set(uris as string[])],
    declaredAuthMethod: String(method),
    logoUri: https(doc.logo_uri),
    clientUri: https(doc.client_uri),
  };
}

interface Entry {
  client: CimdClient | null;
  error: string | null;
  freshUntil: number;
  staleUntil: number;
}

/** HTTP client used to fetch documents. */
export type CimdFetch = (url: string, init: RequestInit) => Promise<Response>;

/** Options of `CimdResolver`. */
export interface CimdResolverOptions {
  /** HTTP client; defaults to the global `fetch`. */
  fetch?: CimdFetch;
  /** Clock in milliseconds (tests). */
  now?: () => number;
  /** Lets tests reach hosts that `isInternalHost` refuses. */
  allowInternalHosts?: boolean;
  /** Name resolution checked against internal addresses; defaults to the system resolver when `fetch` is the global one, and to none when tests inject `fetch`. */
  lookup?: CimdLookup | null;
}

/** Fetches, validates and caches metadata documents. */
export class CimdResolver {
  private readonly cache = new Map<string, Entry>();
  private readonly pending = new Map<string, Promise<Entry>>();
  /** HTTP client, replaceable by tests. */
  fetch: CimdFetch;
  private readonly now: () => number;
  private readonly allowInternal: boolean;
  private readonly lookup: CimdLookup | null;

  constructor(options: CimdResolverOptions = {}) {
    this.fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.now = options.now ?? Date.now;
    this.allowInternal = options.allowInternalHosts === true;
    this.lookup = options.lookup !== undefined ? options.lookup : options.fetch ? null : systemLookup;
  }

  /** Resolves a client id URL; throws `CimdError` when the document is missing or invalid. */
  async resolve(clientId: string): Promise<CimdClient> {
    if (!isCimdClientId(clientId)) throw new CimdError("client_id is not a valid client metadata document URL.");
    if (!this.allowInternal && isInternalHost(new URL(clientId).hostname)) throw new CimdError("The client metadata document host is not reachable from this server.");
    const now = this.now();
    const cached = this.cache.get(clientId);
    if (cached && cached.freshUntil > now) return this.unwrap(cached);
    let entry: Entry;
    let running = this.pending.get(clientId);
    if (!running) {
      running = this.load(clientId).finally(() => this.pending.delete(clientId));
      this.pending.set(clientId, running);
    }
    entry = await running;
    if (!entry.client && cached?.client && cached.staleUntil > now) {
      // Keep serving the last good document through a failed refresh.
      return cached.client;
    }
    this.store(clientId, entry);
    return this.unwrap(entry);
  }

  /** Drops cached documents (tests and cache reloads). */
  clear(): void {
    this.cache.clear();
  }

  private unwrap(entry: Entry): CimdClient {
    if (entry.client) return entry.client;
    throw new CimdError(entry.error ?? "The client metadata document could not be read.");
  }

  private store(clientId: string, entry: Entry): void {
    this.cache.delete(clientId);
    this.cache.set(clientId, entry);
    while (this.cache.size > MAX_ENTRIES) this.cache.delete(this.cache.keys().next().value as string);
  }

  private async load(clientId: string): Promise<Entry> {
    const now = this.now();
    const fail = (error: string): Entry => ({ client: null, error, freshUntil: now + NEGATIVE_TTL_MS, staleUntil: now + NEGATIVE_TTL_MS });
    if (!this.allowInternal && this.lookup) {
      let addresses: readonly string[];
      try {
        addresses = await this.lookup(new URL(clientId).hostname);
      } catch {
        return fail("The client metadata document host could not be resolved.");
      }
      if (!addresses.length || addresses.some((address) => isInternalHost(address.includes(":") ? `[${address}]` : address))) return fail("The client metadata document host is not reachable from this server.");
    }
    let response: Response;
    try {
      response = await this.fetch(clientId, { method: "GET", redirect: "manual", headers: { accept: "application/json" }, signal: AbortSignal.timeout(CIMD_TIMEOUT_MS) });
    } catch {
      return fail("The client metadata document could not be fetched.");
    }
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => {});
      return fail(`The client metadata document answered HTTP ${response.status}.`);
    }
    try {
      const text = await readCapped(response);
      let value: unknown;
      try {
        value = JSON.parse(text);
      } catch {
        return fail("The client metadata document is not valid JSON.");
      }
      const client = parseCimdDocument(clientId, value);
      const ttl = ttlOf(response);
      return { client, error: null, freshUntil: now + ttl, staleUntil: now + Math.max(ttl, STALE_MS) };
    } catch (e) {
      return fail(e instanceof CimdError ? e.message : "The client metadata document could not be read.");
    }
  }
}

/**
 * API tokens (spec 1.0.0-web-mode): bearer tokens for Claude Code, Codex,
 * scripts and the `/api/v1` routes. The plain value `<bin>_<32 base62>`
 * exists only in the answer of `createApiToken`; the vault keeps its
 * SHA-256, a short prefix to recognize it, scopes and dates. The last use
 * is recorded at most once a minute per token.
 */
import { randomBytes } from "node:crypto";
import { manifest } from "../app/manifest.ts";
import { error } from "../app/errors.ts";
import { SCOPES, type ApiTokenInfo, type CreatedApiToken, type RotatedApiToken, type Scope } from "./contract.ts";
import { randomBase62, sha256 } from "./crypto.ts";
import { loadAuth, mutateAuth, nowIso, type StoredToken } from "./store.ts";

const TOKEN_PREFIX = manifest.bin.toLowerCase().replace(/[^a-z0-9]/g, "") || "termfy";
const LAST_USED_RESOLUTION_MS = 60_000;

function info(token: StoredToken): ApiTokenInfo {
  return { id: token.id, name: token.name, prefix: token.prefix, scopes: [...token.scopes], createdAt: token.createdAt, lastUsedAt: token.lastUsedAt, expiresAt: token.expiresAt };
}

/** Normalizes a scope list: known values only, at least one. */
export function normalizeScopes(scopes: readonly string[]): Scope[] {
  const unknown = scopes.filter((s) => !SCOPES.includes(s as Scope));
  if (unknown.length) throw error.usage(`Unknown scope: ${unknown.join(", ")}. Use ${SCOPES.join(", ")}.`);
  const unique = [...new Set(scopes)] as Scope[];
  if (!unique.length) throw error.usage(`Give at least one scope: ${SCOPES.join(", ")}.`);
  return unique;
}

/** Creates an API token. The plain value is returned only here. */
export function createApiToken(name: string, scopes: Scope[], expiresAt: string | null): CreatedApiToken {
  const label = name.trim();
  if (!label || label.length > 80) throw error.usage("Name the token (1 to 80 characters).");
  if (expiresAt !== null && !(Date.parse(expiresAt) > Date.now())) throw error.usage("The expiry must be a future date.");
  const token = `${TOKEN_PREFIX}_${randomBase62(32)}`;
  const stored: StoredToken = {
    id: `tok_${randomBytes(5).toString("hex")}`,
    name: label,
    prefix: token.slice(0, TOKEN_PREFIX.length + 5),
    hash: sha256(token),
    scopes: normalizeScopes(scopes),
    createdAt: nowIso(),
    lastUsedAt: null,
    expiresAt,
  };
  mutateAuth((state) => {
    state.tokens.push(stored);
  });
  return { token, info: info(stored) };
}

/** Lists API tokens without secrets, newest first. */
export function listApiTokens(): ApiTokenInfo[] {
  return loadAuth().tokens.map(info).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Revokes an API token by id. Returns false when it did not exist. */
export function revokeApiToken(id: string): boolean {
  return mutateAuth((state) => {
    const before = state.tokens.length;
    state.tokens = state.tokens.filter((t) => t.id !== id);
    return state.tokens.length !== before;
  });
}

/**
 * Rotates an API token in a single vault write: creates a new token with the
 * same name and scopes and removes the old one.
 *
 * Expiry rules:
 * - `expiresAt === undefined`: keeps the original rule (no expiry stays null;
 *   an expiring token gets its original duration counted from now).
 * - `expiresAt === null`: removes the expiry.
 * - ISO date string: sets that expiry (must be in the future).
 */
export function rotateApiToken(id: string, expiresAt?: string | null): RotatedApiToken {
  if (typeof expiresAt === "string" && !(Date.parse(expiresAt) > Date.now())) {
    throw error.usage("The expiry must be a future date.");
  }
  const token = `${TOKEN_PREFIX}_${randomBase62(32)}`;
  return mutateAuth((state) => {
    const index = state.tokens.findIndex((t) => t.id === id);
    if (index === -1) throw error.notFound(`Token "${id}" does not exist.`);
    const old = state.tokens[index]!;
    const now = Date.now();
    let nextExpiresAt: string | null;
    if (expiresAt === undefined) {
      if (old.expiresAt === null) {
        nextExpiresAt = null;
      } else {
        const duration = Date.parse(old.expiresAt) - Date.parse(old.createdAt);
        nextExpiresAt = new Date(now + Math.max(duration, 1000)).toISOString();
      }
    } else {
      nextExpiresAt = expiresAt;
    }
    const stored: StoredToken = {
      id: `tok_${randomBytes(5).toString("hex")}`,
      name: old.name,
      prefix: token.slice(0, TOKEN_PREFIX.length + 5),
      hash: sha256(token),
      scopes: [...old.scopes],
      createdAt: new Date(now).toISOString(),
      lastUsedAt: null,
      expiresAt: nextExpiresAt,
    };
    state.tokens.splice(index, 1, stored);
    return { token, info: info(stored), replaced: old.id };
  });
}

/** Checks an API token, returning the token or why it was refused. */
export function checkApiToken(plain: string): { token: StoredToken; reason: null } | { token: null; reason: "unknown" | "expired" } {
  if (!plain.startsWith(`${TOKEN_PREFIX}_`)) return { token: null, reason: "unknown" };
  const hash = sha256(plain);
  const token = loadAuth().tokens.find((t) => t.hash === hash);
  if (!token) return { token: null, reason: "unknown" };
  if (token.expiresAt && Date.parse(token.expiresAt) <= Date.now()) return { token: null, reason: "expired" };
  if (!token.lastUsedAt || Date.now() - Date.parse(token.lastUsedAt) > LAST_USED_RESOLUTION_MS) {
    try {
      mutateAuth((state) => {
        const stored = state.tokens.find((t) => t.id === token.id);
        if (stored) stored.lastUsedAt = nowIso();
      });
    } catch {
      // Recording the last use never blocks a valid request.
    }
  }
  return { token, reason: null };
}

/** Finds the valid token whose hash matches `plain`, recording its use. */
export function matchApiToken(plain: string): StoredToken | null {
  return checkApiToken(plain).token;
}

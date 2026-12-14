/**
 * Authentication state kept in the encrypted vault (spec 1.0.0-web-mode).
 *
 * Every collection is one reserved vault entry, JSON-encoded:
 *
 * - `@auth/users`          web users (argon2id password hashes);
 * - `@auth/tokens`         API tokens (SHA-256 hashes);
 * - `@auth/oauth-clients`  OAuth clients registered or seen by CIMD;
 * - `@auth/oauth-grants`   OAuth grants with hashed refresh and access tokens;
 * - `@auth/keys`           random keys (session signing).
 *
 * Reads are cached by the vault file's modification time and size, so a
 * running `serve` sees tokens created by the CLI without a restart and
 * without decrypting the vault on every request. Writes go through
 * `updateVault`, which holds the cross-process lock.
 */
import { statSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { exists, paths } from "../config/paths.ts";
import { readVault, updateVault, type Vault } from "../config/credentials.ts";
import type { Scope } from "./contract.ts";

/** Prefix of every authentication entry in the vault. */
export const AUTH_PREFIX = "@auth/";

/** Web user as stored. */
export interface StoredUser {
  username: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
}

/** API token as stored (never the plain value). */
export interface StoredToken {
  id: string;
  name: string;
  prefix: string;
  hash: string;
  scopes: Scope[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
}

/** OAuth client registered by RFC 7591 or seen through a metadata document. */
export interface StoredClient {
  clientId: string;
  name: string;
  registration: "dcr" | "cimd";
  redirectUris: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

/** Hashed access token of a grant. */
export interface StoredAccess {
  hash: string;
  expiresAt: string;
}

/** One authorization of a client by a web user. */
export interface StoredGrant {
  id: string;
  clientId: string;
  username: string;
  scopes: Scope[];
  resource: string;
  refreshHash: string;
  /** Refresh tokens already rotated; presenting one revokes the grant. */
  retiredRefreshHashes: string[];
  access: StoredAccess[];
  createdAt: string;
  lastUsedAt: string;
  /** Expiry of the current refresh token. */
  expiresAt: string;
}

/** Random keys owned by the auth layer. */
export interface StoredKeys {
  session: string;
}

/** Whole authentication state. */
export interface AuthState {
  users: StoredUser[];
  tokens: StoredToken[];
  clients: StoredClient[];
  grants: StoredGrant[];
  keys: StoredKeys | null;
}

const ENTRIES = {
  users: `${AUTH_PREFIX}users`,
  tokens: `${AUTH_PREFIX}tokens`,
  clients: `${AUTH_PREFIX}oauth-clients`,
  grants: `${AUTH_PREFIX}oauth-grants`,
  keys: `${AUTH_PREFIX}keys`,
} as const;

function parse<T>(vault: Vault, name: string, fallback: T): T {
  const raw = vault[name];
  if (raw === undefined) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function fromVault(vault: Vault): AuthState {
  return {
    users: parse(vault, ENTRIES.users, []),
    tokens: parse(vault, ENTRIES.tokens, []),
    clients: parse(vault, ENTRIES.clients, []),
    grants: parse(vault, ENTRIES.grants, []),
    keys: parse<StoredKeys | null>(vault, ENTRIES.keys, null),
  };
}

function intoVault(vault: Vault, state: AuthState): void {
  vault[ENTRIES.users] = JSON.stringify(state.users);
  vault[ENTRIES.tokens] = JSON.stringify(state.tokens);
  vault[ENTRIES.clients] = JSON.stringify(state.clients);
  vault[ENTRIES.grants] = JSON.stringify(state.grants);
  if (state.keys) vault[ENTRIES.keys] = JSON.stringify(state.keys);
}

let cache: { stamp: string; state: AuthState } | null = null;

function stamp(): string {
  const path = paths.credentials();
  if (!exists(path)) return `${path}:none`;
  const info = statSync(path);
  return `${path}:${info.mtimeMs}:${info.size}`;
}

/** Reads the authentication state (cached while the vault file is unchanged). */
export function loadAuth(): AuthState {
  const current = stamp();
  if (cache && cache.stamp === current) return structuredClone(cache.state);
  const state = exists(paths.credentials()) ? fromVault(readVault()) : fromVault({});
  cache = { stamp: current, state };
  return structuredClone(state);
}

/**
 * Changes the authentication state under the vault lock. The mutator
 * returns `false` to skip the write. Returns the mutator's result.
 */
export function mutateAuth<T>(mutator: (state: AuthState) => T): T {
  let result!: T;
  updateVault((vault) => {
    const state = fromVault(vault);
    result = mutator(state);
    if ((result as unknown) === false) return false;
    intoVault(vault, state);
  });
  cache = null;
  return result;
}

/** Removes every `@auth/` entry, keeping the user credentials. */
export function clearAuth(): void {
  updateVault((vault) => {
    let changed = false;
    for (const name of Object.keys(vault)) {
      if (name.startsWith(AUTH_PREFIX)) {
        delete vault[name];
        changed = true;
      }
    }
    return changed;
  });
  cache = null;
}

/** Returns the session signing key, creating it on first use. */
export function sessionKey(): string {
  const current = loadAuth().keys?.session;
  if (current) return current;
  return mutateAuth((state) => {
    if (!state.keys) state.keys = { session: randomBytes(32).toString("hex") };
    return state.keys.session;
  });
}

/** Current time as an ISO string. */
export function nowIso(): string {
  return new Date().toISOString();
}

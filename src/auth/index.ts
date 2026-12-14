/**
 * Public surface of the authentication layer (spec 1.0.0-web-mode).
 *
 * The server, the CLI, the MCP tools and the TUI import only from here.
 * Every piece of state lives in the encrypted vault under `@auth/`
 * (`store.ts`); see `contract.ts` for the shared types.
 */
import type { AuthSummary, Principal, Scope } from "./contract.ts";
import { matchAccessToken, listOAuthClients } from "./oauth/server.ts";
import { clearAuth, loadAuth } from "./store.ts";
import { matchApiToken } from "./tokens.ts";

export * from "./contract.ts";
export { createUser, setPassword, removeUser, listUsers, verifyLogin, createSession, readSession, setupCode, consumeSetupCode, isValidUsername, PASSWORD_MIN, SESSION_SECONDS } from "./users.ts";
export { createApiToken, listApiTokens, revokeApiToken, normalizeScopes } from "./tokens.ts";
export {
  oauthRoutes,
  listOAuthClients,
  revokeOAuthClient,
  wwwAuthenticate,
  mcpResource,
  normalizeBase,
  authorizationServerMetadata,
  protectedResourceMetadata,
  resetOAuthMemory,
  OAUTH_SCOPES,
} from "./oauth/server.ts";
export { RateLimiter } from "./limiter.ts";

/** Counts of users, tokens and OAuth clients, without secrets. */
export function authSummary(): AuthSummary {
  const state = loadAuth();
  const clients = listOAuthClients();
  return {
    needsSetup: state.users.length === 0,
    users: state.users.length,
    apiTokens: state.tokens.length,
    oauthClients: clients.length,
    connectedClients: clients.filter((c) => c.connected).length,
  };
}

/**
 * Authenticates an `Authorization: Bearer <token>` header. Accepts API
 * tokens and OAuth access tokens issued for `resource`.
 */
export async function authenticateBearer(header: string | null, resource: string): Promise<Principal | null> {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  if (!match) return null;
  const plain = match[1]!;
  const token = matchApiToken(plain);
  if (token) return { kind: "api-token", subject: token.id, label: token.name, scopes: token.scopes };
  return matchAccessToken(plain, resource);
}

/** True when the principal holds the scope (admin ⊃ write ⊃ read). */
export function hasScope(principal: Principal, needed: Scope): boolean {
  const rank: Record<Scope, number> = { read: 0, write: 1, admin: 2 };
  return principal.scopes.some((scope) => rank[scope] >= rank[needed]);
}

/** Removes every `@auth/` entry from the vault, keeping user credentials. */
export function resetAuth(): void {
  clearAuth();
}

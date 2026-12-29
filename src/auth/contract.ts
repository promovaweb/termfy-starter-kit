/**
 * Authentication contract of the web mode (spec 1.0.0-web-mode).
 *
 * Shared types between `src/auth/` (which implements them) and
 * `src/server/` (which consumes them). Every piece of authentication state
 * (web users, API tokens, OAuth clients, grants and keys) lives in the
 * encrypted vault of the binary, under the reserved `@auth/` namespace.
 * Nothing here is ever logged, returned by an MCP tool, printed in a TUI
 * frame or sent to the web app, except where a type says so explicitly
 * (the plain API token, returned once at creation).
 */

/** Permission levels. `admin` implies `write`, which implies `read`. */
export type Scope = "read" | "write" | "admin";

/** Why an `Authorization: Bearer` check failed (for the server access log only). */
export type BearerFailureReason = "missing" | "malformed" | "unknown" | "expired" | "wrong_resource";

/** Result of `checkBearer`: either a valid principal or a log-only failure reason. */
export type BearerCheckResult =
  | { principal: Principal; reason: null }
  | { principal: null; reason: BearerFailureReason };

/** All scopes, from the weakest to the strongest. */
export const SCOPES: readonly Scope[] = Object.freeze(["read", "write", "admin"]);

/** How a request proved who it is. */
export type PrincipalKind = "session" | "api-token" | "oauth";

/** The authenticated caller of one request. */
export interface Principal {
  kind: PrincipalKind;
  /** Web username, API token id or OAuth client id. */
  subject: string;
  /** Human label: username, token name or OAuth client name. */
  label: string;
  scopes: readonly Scope[];
  /** OAuth only: resource (RFC 8707) the access token was issued for. */
  resource?: string;
}

/** Public view of a web user (never carries the password hash). */
export interface UserInfo {
  username: string;
  createdAt: string;
  lastLoginAt: string | null;
}

/** Public view of an API token (the secret is shown once, at creation). */
export interface ApiTokenInfo {
  id: string;
  name: string;
  /** First characters of the token, e.g. `mybin_ab12`, to recognize it. */
  prefix: string;
  scopes: Scope[];
  createdAt: string;
  lastUsedAt: string | null;
  /** ISO date, or null when the token never expires. */
  expiresAt: string | null;
}

/** Result of `createApiToken`: the only moment the plain token exists. */
export interface CreatedApiToken {
  token: string;
  info: ApiTokenInfo;
}

/** Result of `rotateApiToken`: the new token and the id it replaced. */
export interface RotatedApiToken extends CreatedApiToken {
  replaced: string;
}

/** Public view of an OAuth client and its active grant. */
export interface OAuthClientInfo {
  clientId: string;
  name: string;
  /** `dcr` for dynamic registration (RFC 7591), `cimd` for a metadata document URL. */
  registration: "dcr" | "cimd";
  redirectUris: string[];
  scopes: Scope[];
  createdAt: string;
  lastUsedAt: string | null;
  /** True while a refresh or access token is valid for this client. */
  connected: boolean;
}

/** Summary used by `server status`, the TUI and the web overview. */
export interface AuthSummary {
  /** True while no web user exists: the server serves only the setup flow. */
  needsSetup: boolean;
  users: number;
  apiTokens: number;
  oauthClients: number;
  connectedClients: number;
}

/**
 * Context the OAuth routes need from the server: the public base URL (used
 * in metadata documents and `WWW-Authenticate`) and the session reader, so
 * `/oauth/authorize` knows whether a web user is logged in.
 */
export interface OAuthRouteContext {
  publicUrl: string;
  /** Returns the logged-in web user of the request, or null. */
  sessionUser(request: Request): Promise<string | null>;
  /** Address of the caller for the attempt limits, resolved by the server. */
  clientAddress?(request: Request): string;
}

/** A route handler: returns a Response, or null when the path is not its own. */
export type RouteHandler = (request: Request, url: URL) => Promise<Response | null>;

/**
 * Functions `src/auth/index.ts` exports. The server imports only these.
 *
 * Users and sessions:
 * - `authSummary(): AuthSummary`
 * - `generatePassword(length?): string` (24 unambiguous characters, unbiased)
 * - `createUser(username, password): UserInfo` (first user or `server user set`)
 * - `setPassword(username, password): void`
 * - `listUsers(): UserInfo[]`
 * - `verifyLogin(username, password): Promise<boolean>`
 * - `createSession(username): string` (cookie value, signed, 12 h)
 * - `readSession(cookieValue): string | null` (username)
 * - `setupCode(): string` (one-time code printed by `serve` while needsSetup)
 * - `consumeSetupCode(code): boolean`
 *
 * API tokens:
 * - `createApiToken(name, scopes, expiresAt): CreatedApiToken`
 * - `rotateApiToken(id, expiresAt?): RotatedApiToken`
 * - `listApiTokens(): ApiTokenInfo[]`
 * - `revokeApiToken(id): boolean`
 *
 * OAuth 2.1 authorization server:
 * - `oauthRoutes(ctx: OAuthRouteContext): RouteHandler` (well-known documents,
 *   /oauth/register, /oauth/authorize, /oauth/token, /oauth/revoke)
 * - `listOAuthClients(): OAuthClientInfo[]`
 * - `revokeOAuthClient(clientId): boolean`
 * - `wwwAuthenticate(publicUrl, error?): string` (value of the 401 header)
 *
 * Request authentication:
 * - `checkBearer(authorizationHeader, resource): Promise<BearerCheckResult>`
 *   returns the principal or the log-only failure reason.
 * - `authenticateBearer(authorizationHeader, resource): Promise<Principal | null>`
 *   accepts API tokens and OAuth access tokens.
 * - `hasScope(principal, needed: Scope): boolean`
 *
 * Maintenance:
 * - `resetAuth(): void` removes every `@auth/` entry and keeps user credentials.
 */
export {};

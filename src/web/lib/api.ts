/**
 * Client of the HTTP API `/api/v1` for the web app (spec 1.0.0-web-mode).
 * The browser session cookie authenticates every call; same-origin writes
 * carry the `Origin` header the server checks. Errors become `ApiError`
 * with the server's code, message and field issues.
 */
import type {
  AboutResponse,
  ConfigEntry,
  CredentialEntry,
  DocsResponse,
  OAuthClientListResponse,
  OverviewResponse,
  SessionResponse,
  TokenCreateResponse,
  TokenListResponse,
  ToolCallResponse,
  ToolSummary,
} from "../../server/api-types";
import type { Scope } from "../../auth/contract";

export type {
  AboutResponse,
  ConfigEntry,
  CredentialEntry,
  OAuthClientListResponse,
  OverviewResponse,
  SessionResponse,
  TokenCreateResponse,
  TokenListResponse,
  ToolCallResponse,
  ToolSummary,
  Scope,
};
export type { ApiTokenInfo, OAuthClientInfo } from "../../auth/contract";

/** Error answered by the API. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: Array<{ path: string; message: string }> = [],
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "offline", "The server did not answer. Check that it is still running.");
  }
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => null)) as { error?: { code: string; message: string; issues?: Array<{ path: string; message: string }> } } | null;
  if (!response.ok) {
    const error = data?.error;
    if (response.status === 401 && !path.startsWith("/api/v1/session") && !path.startsWith("/api/v1/setup")) window.dispatchEvent(new Event("session-expired"));
    throw new ApiError(response.status, error?.code ?? "http", error?.message ?? `Request failed with ${response.status}.`, error?.issues);
  }
  return data as T;
}

/** Calls of the API used by the pages. */
export const api = {
  session: () => request<SessionResponse>("GET", "/api/v1/session"),
  login: (username: string, password: string) => request<SessionResponse>("POST", "/api/v1/session", { username, password }),
  logout: () => request<void>("DELETE", "/api/v1/session"),
  setup: (setupCode: string, username: string, password: string) => request<SessionResponse>("POST", "/api/v1/setup", { setupCode, username, password }),
  about: () => request<AboutResponse>("GET", "/api/v1/about"),
  overview: () => request<OverviewResponse>("GET", "/api/v1/overview"),
  docs: () => request<DocsResponse>("GET", "/api/v1/docs"),
  openapi: () => request<Record<string, unknown>>("GET", "/api/v1/openapi.json"),
  tools: () => request<ToolSummary[]>("GET", "/api/v1/tools"),
  callTool: (name: string, args: Record<string, unknown>) => request<ToolCallResponse>("POST", `/api/v1/tools/${encodeURIComponent(name)}`, args),
  config: () => request<ConfigEntry[]>("GET", "/api/v1/config"),
  setConfig: (key: string, value: string) => request<ConfigEntry>("PUT", "/api/v1/config", { key, value }),
  credentials: () => request<CredentialEntry[]>("GET", "/api/v1/credentials"),
  setCredential: (name: string, value: string) => request<CredentialEntry>("PUT", "/api/v1/credentials", { name, value }),
  removeCredential: (name: string) => request<void>("DELETE", `/api/v1/credentials/${encodeURIComponent(name)}`),
  tokens: () => request<TokenListResponse>("GET", "/api/v1/tokens"),
  createToken: (name: string, scopes: Scope[], expiresAt: string | null) => request<TokenCreateResponse>("POST", "/api/v1/tokens", { name, scopes, expiresAt }),
  revokeToken: (id: string) => request<void>("DELETE", `/api/v1/tokens/${encodeURIComponent(id)}`),
  oauthClients: () => request<OAuthClientListResponse>("GET", "/api/v1/oauth/clients"),
  revokeOAuthClient: (id: string) => request<void>("DELETE", `/api/v1/oauth/clients/${encodeURIComponent(id)}`),
  consentRequest: (id: string) =>
    request<{ requestId: string; clientId: string; clientName: string; registration: "dcr" | "cimd"; redirectHost: string; scopes: Scope[]; resource: string }>(
      "GET",
      `/oauth/authorize/request?request_id=${encodeURIComponent(id)}`,
    ),
  consent: (requestId: string, approve: boolean, scopes: Scope[]) => request<{ redirect: string }>("POST", "/oauth/authorize", { request_id: requestId, approve, scopes }),
};

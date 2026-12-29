/**
 * MCP over Streamable HTTP at `/mcp` (spec 1.0.0-web-mode).
 *
 * Stateless: each POST builds a fresh `McpServer` with `createServer()`
 * (the same tools, resources and prompts as stdio) and a web-standard
 * transport answering in JSON. GET and DELETE answer 405, which tells
 * clients there is no server-sent stream nor session to close.
 *
 * Authentication: `Authorization: Bearer` with an API token or an OAuth
 * access token issued for `<public_url>/mcp`. Without it the answer is 401
 * with `WWW-Authenticate` pointing to the protected resource metadata, which
 * is how ChatGPT and claude.ai discover the OAuth server. Calling a tool
 * that is not read-only (`readOnlyHint`) needs the `write` scope.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { checkBearer, hasScope, wwwAuthenticate } from "../auth/index.ts";
import { createServer } from "../mcp/server.ts";
import { corsHeaders, json, setAuthFailure, type ServerContext } from "./http.ts";
import { readOnlyToolNames } from "./tool-bridge.ts";

function withHeaders(response: Response, headers: Record<string, string>): Response {
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
}

function rpcError(id: unknown, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/** Handles `/mcp`; returns null for other paths. */
export async function handleMcp(request: Request, url: URL, ctx: ServerContext): Promise<Response | null> {
  if (url.pathname !== "/mcp" && url.pathname !== "/mcp/") return null;
  const cors = corsHeaders(request, ctx);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  const auth = await checkBearer(request.headers.get("authorization"), ctx.mcpUrl);
  if (!auth.principal) {
    setAuthFailure(request, auth.reason);
    const error = request.headers.has("authorization") ? "invalid_token" : undefined;
    return json({ error: { code: "unauthenticated", message: "Send a bearer token: an API token or an OAuth access token." } }, 401, {
      ...cors,
      "www-authenticate": wwwAuthenticate(ctx.publicUrl, error),
    });
  }
  const principal = auth.principal;
  if (!hasScope(principal, "read")) return json({ error: { code: "forbidden", message: "This token has no MCP scope." } }, 403, cors);

  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(rpcError(null, -32700, "Parse error: send a JSON-RPC message."), 400, cors);
  }

  if (!hasScope(principal, "write")) {
    const messages = Array.isArray(body) ? body : [body];
    const readOnly = await readOnlyToolNames();
    for (const message of messages as Array<{ id?: unknown; method?: unknown; params?: { name?: unknown } }>) {
      if (message?.method === "tools/call" && !readOnly.has(String(message.params?.name ?? ""))) {
        return json(rpcError(message.id, -32001, `Tool "${String(message.params?.name)}" changes data and needs the "write" scope.`), 403, {
          ...cors,
          "www-authenticate": wwwAuthenticate(ctx.publicUrl, "insufficient_scope"),
        });
      }
    }
  }

  const { server } = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request, { parsedBody: body });
    return withHeaders(response, cors);
  } finally {
    void transport.close();
    void server.close();
  }
}

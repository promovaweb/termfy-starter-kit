/**
 * OpenAPI 3.1 description of `/api/v1` (spec 1.0.0-web-mode), served at
 * `/api/v1/openapi.json`. The fixed routes are described here; every MCP
 * tool adds `POST /api/v1/tools/<name>` with its JSON Schema as the body.
 */
import { manifest } from "../app/manifest.ts";
import { bodySchema, ConfigBody, CredentialBody, LoginBody, SetupBody, TokenBody } from "./bodies.ts";
import type { ToolSummary } from "./api-types.ts";
import type { ServerContext } from "./http.ts";

type Operation = { summary: string; scope: string; body?: Record<string, unknown> };

const FIXED: Record<string, Record<string, Operation>> = {
  "/api/v1/session": {
    get: { summary: "Current web session and whether the first user is missing.", scope: "public" },
    post: { summary: "Log in with username and password; sets the session cookie.", scope: "public", body: bodySchema(LoginBody) },
    delete: { summary: "Log out.", scope: "session" },
  },
  "/api/v1/setup": { post: { summary: "Create the first user with the setup code printed by serve.", scope: "public while no user exists", body: bodySchema(SetupBody) } },
  "/api/v1/about": { get: { summary: "Identity of the binary.", scope: "public" } },
  "/api/v1/overview": { get: { summary: "Server URLs, authentication summary, doctor and counts.", scope: "read" } },
  "/api/v1/doctor": { get: { summary: "Environment diagnostics.", scope: "read" } },
  "/api/v1/docs": { get: { summary: "Embedded documentation in Markdown.", scope: "read" } },
  "/api/v1/openapi.json": { get: { summary: "This API described in OpenAPI 3.1.", scope: "public" } },
  "/api/v1/tools": { get: { summary: "Every MCP tool with its input JSON Schema.", scope: "read" } },
  "/api/v1/config": {
    get: { summary: "Settings keys with effective values.", scope: "read" },
    put: { summary: "Set one settings key (text value converted by the schema).", scope: "admin", body: bodySchema(ConfigBody) },
  },
  "/api/v1/credentials": {
    get: { summary: "Credential names with masked values.", scope: "admin" },
    put: { summary: "Set a credential.", scope: "admin", body: bodySchema(CredentialBody) },
  },
  "/api/v1/credentials/{name}": { delete: { summary: "Remove a credential.", scope: "admin" } },
  "/api/v1/tokens": {
    get: { summary: "API tokens without secrets.", scope: "admin" },
    post: { summary: "Create an API token; the value is returned once.", scope: "admin", body: bodySchema(TokenBody) },
  },
  "/api/v1/tokens/{id}": { delete: { summary: "Revoke an API token.", scope: "admin" } },
  "/api/v1/oauth/clients": { get: { summary: "OAuth clients and their connection state.", scope: "admin" } },
  "/api/v1/oauth/clients/{id}": { delete: { summary: "Revoke an OAuth client and its grants.", scope: "admin" } },
};

function operation(op: Operation): Record<string, unknown> {
  return {
    summary: op.summary,
    description: `Scope: ${op.scope}.`,
    ...(op.scope === "public" ? { security: [] } : {}),
    ...(op.body ? { requestBody: { required: false, content: { "application/json": { schema: op.body } } } } : {}),
    responses: { "200": { description: "Success." }, default: { description: "Error: { error: { code, message, issues? } }." } },
  };
}

/** Builds the OpenAPI document for the running server. */
export function openApiDocument(ctx: ServerContext, tools: ToolSummary[]): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [path, methods] of Object.entries(FIXED)) {
    paths[path] = Object.fromEntries(Object.entries(methods).map(([method, op]) => [method, operation(op)]));
  }
  for (const tool of tools) {
    paths[`/api/v1/tools/${tool.name}`] = {
      post: operation({ summary: tool.title ? `${tool.title}: ${tool.description}` : tool.description, scope: tool.readOnly ? "read" : "write", body: tool.inputSchema }),
    };
  }
  return {
    openapi: "3.1.0",
    info: { title: `${manifest.title} API`, version: manifest.version, description: manifest.description },
    servers: [{ url: ctx.publicUrl }],
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", description: `API token created with "${manifest.bin} server token create".` },
        session: { type: "apiKey", in: "cookie", name: "session", description: "Web session of the embedded app." },
      },
    },
    security: [{ bearer: [] }, { session: [] }],
    paths,
  };
}

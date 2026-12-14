/**
 * Bridge between the HTTP API and the MCP tools (spec 1.0.0-web-mode).
 *
 * The API does not duplicate tool logic: one in-process MCP client, linked
 * to a server built by `createServer()` through `InMemoryTransport`, lists
 * and calls the same tools the stdio and HTTP transports expose, with the
 * same zod validation. Every tool becomes `POST /api/v1/tools/:name`.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { manifest } from "../app/manifest.ts";
import { createServer } from "../mcp/server.ts";
import type { ToolCallResponse, ToolSummary } from "./api-types.ts";
import { HttpError } from "./http.ts";

let clientPromise: Promise<Client> | null = null;

async function connect(): Promise<Client> {
  const { server } = createServer();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: `${manifest.bin}-api`, version: manifest.version });
  await client.connect(clientSide);
  return client;
}

function client(): Promise<Client> {
  clientPromise ??= connect().catch((e) => {
    clientPromise = null;
    throw e;
  });
  return clientPromise;
}

/** Every registered tool with its JSON Schema and read-only flag. */
export async function listTools(): Promise<ToolSummary[]> {
  const { tools } = await (await client()).listTools();
  return tools.map((tool) => ({
    name: tool.name,
    ...(tool.title ? { title: tool.title } : {}),
    description: tool.description ?? "",
    inputSchema: tool.inputSchema as Record<string, unknown>,
    readOnly: tool.annotations?.readOnlyHint === true,
  }));
}

/** Calls a tool and flattens its result. Unknown tools answer 404. */
export async function callTool(name: string, args: Record<string, unknown>): Promise<ToolCallResponse> {
  const tools = await listTools();
  if (!tools.some((t) => t.name === name)) throw new HttpError(404, "not_found", `Tool "${name}" does not exist.`);
  const result = await (await client()).callTool({ name, arguments: args });
  const content = Array.isArray(result.content) ? result.content : [];
  const text = content
    .filter((item): item is { type: "text"; text: string } => Boolean(item) && (item as { type?: unknown }).type === "text")
    .map((item) => item.text)
    .join("\n");
  return { isError: result.isError === true, text, ...(result.structuredContent !== undefined ? { data: result.structuredContent } : {}) };
}

/** Names of the read-only tools (for scope checks on `/mcp`). */
export async function readOnlyToolNames(): Promise<Set<string>> {
  return new Set((await listTools()).filter((t) => t.readOnly).map((t) => t.name));
}

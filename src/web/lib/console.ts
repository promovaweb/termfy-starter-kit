/**
 * Logic of the API console (spec 1.2.0-api-console), without React: reads
 * the operations of the OpenAPI document, prepares an example body, builds
 * the request and the equivalent curl, and sends it to this server only.
 */

/** One operation of the API. */
export interface Operation {
  id: string;
  method: string;
  path: string;
  summary: string;
  /** `public`, `read`, `write`, `admin` or a short condition. */
  scope: string;
  /** Path parameters, in order. */
  params: string[];
  /** JSON Schema of the body, when the operation takes one. */
  body: Record<string, unknown> | null;
  group: "API" | "Tools";
}

/** Who signs the request. */
export type ConsoleAuth = { kind: "session" } | { kind: "token"; token: string } | { kind: "none" };

/** A request ready to send. */
export interface ConsoleRequest {
  method: string;
  path: string;
  body: string | null;
  auth: ConsoleAuth;
}

/** What came back. */
export interface ConsoleResponse {
  status: number;
  statusText: string;
  milliseconds: number;
  bytes: number;
  headers: Array<[string, string]>;
  /** Body as text; JSON is indented. */
  text: string;
}

const METHODS = ["get", "post", "put", "patch", "delete"];
const TOOL_PREFIX = "/api/v1/tools/";

/** Names between braces in a path template. */
export function pathParams(path: string): string[] {
  return [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
}

/** Operations of an OpenAPI document, fixed routes first, then the tools. */
export function readOperations(document: unknown): Operation[] {
  const paths = (document as { paths?: Record<string, Record<string, unknown>> } | null)?.paths ?? {};
  const out: Operation[] = [];
  for (const [path, methods] of Object.entries(paths)) {
    for (const method of METHODS) {
      const op = methods[method] as { summary?: string; description?: string; requestBody?: { content?: Record<string, { schema?: Record<string, unknown> }> } } | undefined;
      if (!op) continue;
      out.push({
        id: `${method.toUpperCase()} ${path}`,
        method: method.toUpperCase(),
        path,
        summary: op.summary ?? "",
        scope: /^Scope: (.+)\.$/.exec(op.description ?? "")?.[1] ?? "",
        params: pathParams(path),
        body: op.requestBody?.content?.["application/json"]?.schema ?? null,
        group: path.startsWith(TOOL_PREFIX) ? "Tools" : "API",
      });
    }
  }
  return out.sort((a, b) => a.group.localeCompare(b.group));
}

/** Example value of a JSON Schema: default, first choice or an empty value of the type. */
export function sample(schema: Record<string, unknown>): unknown {
  if (schema.default !== undefined) return schema.default;
  if (Array.isArray(schema.enum)) return schema.enum[0];
  const options = (schema.anyOf ?? schema.oneOf) as Array<Record<string, unknown>> | undefined;
  if (options?.length) return options.some((o) => o.type === "null") ? null : sample(options[0]!);
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type === "object" || schema.properties) {
    const required = new Set((schema.required as string[] | undefined) ?? []);
    const entries = Object.entries((schema.properties ?? {}) as Record<string, Record<string, unknown>>);
    return Object.fromEntries(entries.filter(([key]) => required.has(key)).map(([key, value]) => [key, sample(value)]));
  }
  if (type === "array") return schema.items ? [sample(schema.items as Record<string, unknown>)] : [];
  if (type === "number" || type === "integer") return 0;
  if (type === "boolean") return false;
  return "";
}

/** Example body of an operation as indented JSON, or null without a body. */
export function sampleBody(operation: Operation): string | null {
  return operation.body ? JSON.stringify(sample(operation.body), null, 2) : null;
}

/** Path with its parameters encoded; a missing one keeps its braces. */
export function fillPath(path: string, values: Record<string, string>): string {
  return path.replace(/\{([^}]+)\}/g, (all, name: string) => (values[name] ? encodeURIComponent(values[name]) : all));
}

/** Why the request cannot be sent, or null when it can. */
export function requestProblem(request: ConsoleRequest): string | null {
  // "//host" and "/\host" would leave this server.
  if (!/^\/(?![/\\])/.test(request.path)) return "The path starts with one slash and stays on this server.";
  const missing = pathParams(request.path);
  if (missing.length) return `Fill in ${missing.join(", ")}.`;
  if (request.auth.kind === "token" && !request.auth.token.trim()) return "Paste an API token, or use your session.";
  if (request.body?.trim()) {
    try {
      JSON.parse(request.body);
    } catch {
      return "The body is not valid JSON.";
    }
  }
  return null;
}

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/** Equivalent curl command. The token is never written: it reads `$API_TOKEN`. */
export function toCurl(request: ConsoleRequest, origin: string): string {
  const parts = [`curl -X ${request.method} ${quote(origin + request.path)}`];
  if (request.auth.kind !== "none") parts.push(`-H "Authorization: Bearer $API_TOKEN"`);
  if (request.body?.trim()) parts.push(`-H 'Content-Type: application/json'`, `-d ${quote(request.body)}`);
  return parts.join(" \\\n  ");
}

/** Text of a body: indented when it is JSON. */
export function prettyBody(text: string, contentType: string): string {
  if (!contentType.includes("json")) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** Sends the request to this server. An HTTP error is a normal answer here. */
export async function sendRequest(request: ConsoleRequest, signal?: AbortSignal): Promise<ConsoleResponse> {
  const headers: Record<string, string> = {};
  const body = request.method !== "GET" && request.body?.trim() ? request.body : undefined;
  if (body) headers["content-type"] = "application/json";
  if (request.auth.kind === "token") headers.authorization = `Bearer ${request.auth.token.trim()}`;
  const started = performance.now();
  const response = await fetch(request.path, { method: request.method, headers, body, signal, credentials: request.auth.kind === "session" ? "same-origin" : "omit" });
  const raw = await response.text();
  return {
    status: response.status,
    statusText: response.statusText,
    milliseconds: Math.round(performance.now() - started),
    bytes: new TextEncoder().encode(raw).length,
    headers: [...response.headers.entries()].sort(([a], [b]) => a.localeCompare(b)),
    text: prettyBody(raw, response.headers.get("content-type") ?? ""),
  };
}

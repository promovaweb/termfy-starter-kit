/**
 * Logic of the API console (spec 1.2.0-api-console): operations read from
 * the real OpenAPI document, example bodies the server schemas accept, and
 * a request that never leaves the server nor writes the token in the curl.
 */
import { expect, test } from "bun:test";
import { ConfigBody, LoginBody, SetupBody, TokenBody } from "../src/server/bodies.ts";
import { openApiDocument } from "../src/server/openapi.ts";
import type { ServerContext } from "../src/server/http.ts";
import { fillPath, prettyBody, readOperations, requestProblem, sample, sampleBody, toCurl, type ConsoleRequest } from "../src/web/lib/console.ts";

const tool = { name: "note_add", description: "Adds a note.", readOnly: false, inputSchema: { type: "object", properties: { text: { type: "string" }, tag: { type: "string" } }, required: ["text"] } };
const operations = readOperations(openApiDocument({ publicUrl: "http://local" } as ServerContext, [tool]));
const byId = (id: string) => operations.find((o) => o.id === id)!;
const request = (over: Partial<ConsoleRequest> = {}): ConsoleRequest => ({ method: "GET", path: "/api/v1/about", body: null, auth: { kind: "session" }, ...over });

test("fixed routes and tools become operations with scope, parameters and body", () => {
  expect(byId("GET /api/v1/overview").scope).toBe("read");
  expect(byId("DELETE /api/v1/tokens/{id}").params).toEqual(["id"]);
  expect(byId("POST /api/v1/tools/note_add")).toMatchObject({ group: "Tools", scope: "write" });
  expect(JSON.parse(sampleBody(byId("POST /api/v1/tools/note_add"))!)).toEqual({ text: "" });
  expect(sampleBody(byId("GET /api/v1/overview"))).toBeNull();
});

test("every write with a body publishes the shape the server validates", () => {
  const keys = (id: string) => Object.keys(JSON.parse(sampleBody(byId(id))!)).sort();
  expect(keys("POST /api/v1/session")).toEqual(Object.keys(LoginBody.shape).sort());
  expect(keys("POST /api/v1/setup")).toEqual(Object.keys(SetupBody.shape).sort());
  expect(keys("PUT /api/v1/config")).toEqual(Object.keys(ConfigBody.shape).sort());
  const token = JSON.parse(sampleBody(byId("POST /api/v1/tokens"))!);
  expect(TokenBody.safeParse({ ...token, name: "ci" }).success).toBe(true);
});

test("sample covers defaults, choices, nullable, arrays and scalars", () => {
  expect(sample({ type: "string", default: "x" })).toBe("x");
  expect(sample({ enum: ["a", "b"] })).toBe("a");
  expect(sample({ anyOf: [{ type: "string" }, { type: "null" }] })).toBeNull();
  expect(sample({ type: "array", items: { type: "integer" } })).toEqual([0]);
  expect(sample({ type: "boolean" })).toBe(false);
});

test("path parameters are encoded and the missing ones stop the request", () => {
  expect(fillPath("/api/v1/tokens/{id}", { id: "a/b" })).toBe("/api/v1/tokens/a%2Fb");
  expect(requestProblem(request({ path: fillPath("/api/v1/tokens/{id}", {}) }))).toContain("id");
  expect(requestProblem(request())).toBeNull();
});

test("requests stay on this server and invalid input is explained", () => {
  for (const path of ["https://example.com", "//example.com/x", "/\\example.com", "api", ""]) expect(requestProblem(request({ path }))).toContain("this server");
  expect(requestProblem(request({ method: "POST", body: "{" }))).toContain("JSON");
  expect(requestProblem(request({ auth: { kind: "token", token: " " } }))).toContain("token");
});

test("curl quotes the body and never carries the token", () => {
  const curl = toCurl(request({ method: "POST", path: "/api/v1/tools/note_add", body: `{"text":"it's"}`, auth: { kind: "token", token: "tf_secret" } }), "http://local");
  expect(curl).not.toContain("tf_secret");
  expect(curl).toContain("$API_TOKEN");
  expect(curl).toContain(`'{"text":"it'\\''s"}'`);
});

test("JSON bodies are indented and other bodies stay as they came", () => {
  expect(prettyBody('{"a":1}', "application/json")).toBe('{\n  "a": 1\n}');
  expect(prettyBody("plain", "text/plain")).toBe("plain");
});

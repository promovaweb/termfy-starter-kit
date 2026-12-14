/**
 * The web mode serves the embedded app for client routes, including the
 * OAuth consent page under /oauth/, while backend paths keep answering
 * JSON (spec 1.0.0-web-mode).
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { HOME_VARIABLE } from "../src/config/paths.ts";
import { startServer, type RunningServer } from "../src/server/index.ts";
import { createEmbeddedWeb } from "../src/server/web.ts";

let dir = "";
let running: RunningServer;
const previous = process.env[HOME_VARIABLE];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "termfy-web-"));
  process.env[HOME_VARIABLE] = dir;
  const page = "<!doctype html><title>app</title><div id=root></div>";
  const web = createEmbeddedWeb({ "/index.html": gzipSync(page).toString("base64"), "/assets/app-abc.js": gzipSync("console.log(1)").toString("base64") })!;
  running = await startServer({ host: "127.0.0.1", port: 0, web, log: false });
});

afterAll(async () => {
  await running.stop();
  rmSync(dir, { recursive: true, force: true });
  if (previous === undefined) delete process.env[HOME_VARIABLE];
  else process.env[HOME_VARIABLE] = previous;
});

test("client routes and the consent page answer the app", async () => {
  for (const path of ["/", "/tokens", "/oauth/consent?request_id=x", "/login"]) {
    const response = await fetch(`${running.ctx.publicUrl}${path}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
});

test("hashed assets are immutable and missing assets are 404", async () => {
  const asset = await fetch(`${running.ctx.publicUrl}/assets/app-abc.js`);
  expect(asset.headers.get("cache-control")).toContain("immutable");
  expect((await fetch(`${running.ctx.publicUrl}/assets/missing.js`)).status).toBe(404);
});

test("backend paths never fall back to the app", async () => {
  const api = await fetch(`${running.ctx.publicUrl}/api/v1/nothing`);
  expect(api.status).toBe(404);
  expect(api.headers.get("content-type")).toContain("application/json");
  const oauth = await fetch(`${running.ctx.publicUrl}/oauth/unknown`);
  expect(oauth.headers.get("content-type")).toContain("application/json");
});

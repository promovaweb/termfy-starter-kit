/**
 * Tests for the caller address behind the attempt limits, the limits of the
 * OAuth routes and the path opened after login.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetOAuthMemory } from "../src/auth/oauth/server.ts";
import { HOME_VARIABLE } from "../src/config/paths.ts";
import { clientAddress, type ServerContext } from "../src/server/http.ts";
import { startServer, type RunningServer } from "../src/server/index.ts";
import { safeNext } from "../src/web/lib/router.tsx";

let dir = "";
let running: RunningServer | null = null;
const previousHome = process.env[HOME_VARIABLE];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "termfy-limits-"));
  process.env[HOME_VARIABLE] = dir;
  resetOAuthMemory();
});

afterEach(async () => {
  await running?.stop();
  running = null;
  resetOAuthMemory();
  rmSync(dir, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env[HOME_VARIABLE];
  else process.env[HOME_VARIABLE] = previousHome;
});

describe("caller address", () => {
  const request = new Request("http://local/", { headers: { "x-forwarded-for": "6.6.6.6, 203.0.113.9" } });
  const ctx = (trustProxy: boolean) => ({ trustProxy }) as ServerContext;

  test("takes the item written by a local proxy, never the one the caller can invent", () => {
    for (const proxy of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "172.18.0.2", "10.0.0.4", "192.168.1.3", "fd00::1"]) {
      expect(clientAddress(request, ctx(true), proxy)).toBe("203.0.113.9");
    }
  });

  test("ignores the header without trust_proxy or from a public address", () => {
    expect(clientAddress(request, ctx(false), "127.0.0.1")).toBe("127.0.0.1");
    for (const peer of ["198.51.100.7", "172.32.0.1", "2001:db8::1"]) expect(clientAddress(request, ctx(true), peer)).toBe(peer);
  });
});

describe("OAuth limits", () => {
  const statuses = async (path: string, init: RequestInit, times: number): Promise<number[]> => {
    running = await startServer({ host: "127.0.0.1", port: 0, web: null, log: false });
    const out: number[] = [];
    for (let i = 0; i < times; i++) {
      const response = await fetch(`http://127.0.0.1:${running.ctx.port}${path}`, { ...init, redirect: "manual", headers: { ...init.headers, "x-forwarded-for": `203.0.113.${i}` } });
      out.push(response.status);
    }
    return out;
  };

  test("a changing X-Forwarded-For does not escape the registration limit", async () => {
    const all = await statuses("/oauth/register", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }, 21);
    expect(all.slice(0, 20)).not.toContain(429);
    expect(all[20]).toBe(429);
  });

  test("a changing X-Forwarded-For does not escape the token limit", async () => {
    const all = await statuses("/oauth/token", { method: "POST", body: new URLSearchParams({ grant_type: "none" }) }, 61);
    expect(all.slice(0, 60)).not.toContain(429);
    expect(all[60]).toBe(429);
  });

  test("/oauth/authorize is limited too", async () => {
    const all = await statuses("/oauth/authorize?client_id=unknown", {}, 31);
    expect(all.slice(0, 30)).not.toContain(429);
    expect(all[30]).toBe(429);
  });
});

test("the path opened after login stays in the app", () => {
  expect(safeNext("/tools?name=about#x")).toBe("/tools?name=about#x");
  expect(safeNext("/oauth/authorize?client_id=a&state=b%20c")).toBe("/oauth/authorize?client_id=a&state=b%20c");
  for (const next of [null, "", "//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "tools"]) expect(safeNext(next)).toBe("/");
});

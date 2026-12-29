/**
 * Tests for the caller address behind the attempt limits, the limits of the
 * OAuth routes and the path opened after login.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createUser, listUsers } from "../src/auth/index.ts";
import { RateLimiter } from "../src/auth/limiter.ts";
import { isInternalHost } from "../src/auth/oauth/cimd.ts";
import { matchRedirectUri, validRedirectUri } from "../src/auth/oauth/redirect.ts";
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

test("client documents are never fetched from inside the network", () => {
  for (const host of ["[::1]", "[::]", "[::127.0.0.1]", "[::ffff:10.0.0.1]", "[::ffff:0:127.0.0.1]", "[64:ff9b::7f00:1]", "[64:ff9b:1::a00:1]", "[2002:7f00:1::]", "[2001:0:4136:e378:8000:63bf:3fff:fdd2]", "[2001::1]", "[2001:db8::1]", "[fd00::1]", "[fe80::1%eth0]", "[ff02::1]", "198.18.0.1", "192.0.0.8", "100.64.0.1"]) {
    expect([host, isInternalHost(host)]).toEqual([host, true]);
  }
  for (const host of ["claude.ai", "[2606:4700::6810:85e5]", "[2001:4860:4860::8888]", "[2a00:1450:4001::200e]", "8.8.8.8", "192.0.78.9"]) expect([host, isInternalHost(host)]).toEqual([host, false]);
});

test("redirect URIs with credentials or an empty fragment are refused", () => {
  expect(validRedirectUri("https://user:pass@example.com/cb")).toBe(false);
  expect(validRedirectUri("http://user@localhost/cb")).toBe(false);
  expect(validRedirectUri("https://example.com/cb")).toBe(true);
  expect(matchRedirectUri(["http://127.0.0.1/cb"], "http://127.0.0.1:9999/cb#")).toBe(false);
  expect(matchRedirectUri(["http://127.0.0.1/cb"], "http://127.0.0.1:9999/cb")).toBe(true);
});

test("a flood of addresses keeps the limiter bounded", () => {
  const limiter = new RateLimiter(1, 60_000);
  for (let i = 0; i < 10_050; i++) limiter.hit(`ip-${i}`, 1000);
  expect(limiter.size).toBe(10_000);
  expect(limiter.hit("ip-10049", 1000)).toBeGreaterThan(0);
});

test("the first access never adds a second user", () => {
  createUser("alice", "valid-password-1", { onlyFirst: true });
  expect(() => createUser("mallory", "valid-password-2", { onlyFirst: true })).toThrow("already has a user");
  expect(listUsers().map((u) => u.username)).toEqual(["alice"]);
});

/**
 * Tests for live `server.public_url` updates, `--public-url` precedence,
 * OAuth token audience rejection after a URL change, manifest `links` in
 * `/api/v1/about`, and the TUI Server tab `u` action.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestRenderer } from "@opentui/core/testing";
import { manifest, parseManifestLinks } from "../src/app/manifest.ts";
import { setupCode } from "../src/auth/index.ts";
import { HOME_VARIABLE, MASTER_KEY_VARIABLE } from "../src/config/paths.ts";
import { getPath, readSettings, setPath, writeSettings } from "../src/config/settings.ts";
import { startServer, type RunningServer } from "../src/server/index.ts";
import { serverScreen } from "../src/tui/screens/server.ts";
import { createScreenContext } from "./tui-context.ts";

let dir = "";
const previousHome = process.env[HOME_VARIABLE];
const previousKey = process.env[MASTER_KEY_VARIABLE];
const servers: RunningServer[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "termfy-public-url-"));
  process.env[HOME_VARIABLE] = dir;
  delete process.env[MASTER_KEY_VARIABLE];
});

afterEach(async () => {
  while (servers.length) await servers.pop()!.stop();
  rmSync(dir, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env[HOME_VARIABLE];
  else process.env[HOME_VARIABLE] = previousHome;
  if (previousKey === undefined) delete process.env[MASTER_KEY_VARIABLE];
  else process.env[MASTER_KEY_VARIABLE] = previousKey;
});

async function boot(publicUrl?: string) {
  const running = await startServer({ host: "127.0.0.1", port: 0, publicUrl, web: null, log: false });
  servers.push(running);
  const local = `http://127.0.0.1:${running.ctx.port}`;
  const setup = await fetch(`${local}/api/v1/setup`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: local },
    body: JSON.stringify({ setupCode: setupCode(), username: "admin", password: "correct horse battery" }),
  });
  expect(setup.status).toBe(201);
  const cookie = (setup.headers.get("set-cookie") ?? "").split(";")[0]!;
  return { running, local, cookie };
}

describe("manifest links and /api/v1/about", () => {
  test("parseManifestLinks keeps only valid https URLs", () => {
    expect(
      parseManifestLinks([
        { label: "Promovaweb", url: "https://promovaweb.com" },
        { label: "Insecure", url: "http://example.com" },
        { label: "Script", url: "javascript:alert(1)" },
        { label: "", url: "https://example.com" },
        "invalid",
      ]),
    ).toEqual([{ label: "Promovaweb", url: "https://promovaweb.com" }]);
    expect(parseManifestLinks(undefined)).toEqual([]);
  });

  test("GET /api/v1/about returns links", async () => {
    const { local } = await boot();
    const about = (await (await fetch(`${local}/api/v1/about`)).json()) as { links: Array<{ label: string; url: string }> };
    expect(about.links.map((l) => l.label)).toEqual(manifest.links.map((l) => l.label));
  });
});

describe("live server.public_url", () => {
  test("PUT /api/v1/config validates and applies server.public_url without restarting", async () => {
    const { local, cookie } = await boot();

    const invalid = await fetch(`${local}/api/v1/config`, {
      method: "PUT",
      headers: { "content-type": "application/json", origin: local, cookie },
      body: JSON.stringify({ key: "server.public_url", value: "https://bad.example/?q=1" }),
    });
    expect(invalid.status).toBe(400);
    expect(getPath(readSettings(), "server.public_url")).toBe("");

    const saved = await fetch(`${local}/api/v1/config`, {
      method: "PUT",
      headers: { "content-type": "application/json", origin: local, cookie },
      body: JSON.stringify({ key: "server.public_url", value: "https://tools.example.com/" }),
    });
    expect(saved.status).toBe(200);
    expect(((await saved.json()) as { value: string }).value).toBe("https://tools.example.com");

    const overview = (await (await fetch(`${local}/api/v1/overview`, { headers: { cookie } })).json()) as {
      server: { publicUrl: string; mcpUrl: string; publicUrlLocked: boolean };
    };
    expect(overview.server.publicUrl).toBe("https://tools.example.com");
    expect(overview.server.mcpUrl).toBe("https://tools.example.com/mcp");
    expect(overview.server.publicUrlLocked).toBe(false);

    const authMeta = (await (await fetch(`${local}/.well-known/oauth-authorization-server`)).json()) as { issuer: string };
    expect(authMeta.issuer).toBe("https://tools.example.com");

    const resourceMeta = (await (await fetch(`${local}/.well-known/oauth-protected-resource/mcp`)).json()) as { resource: string };
    expect(resourceMeta.resource).toBe("https://tools.example.com/mcp");

    // External settings.toml change (CLI or TUI) is picked up without restarting.
    const settings = readSettings();
    setPath(settings, "server.public_url", "https://cli-updated.example.com");
    writeSettings(settings);

    const authMeta2 = (await (await fetch(`${local}/.well-known/oauth-authorization-server`)).json()) as { issuer: string };
    expect(authMeta2.issuer).toBe("https://cli-updated.example.com");
    const resourceMeta2 = (await (await fetch(`${local}/.well-known/oauth-protected-resource/mcp`)).json()) as { resource: string };
    expect(resourceMeta2.resource).toBe("https://cli-updated.example.com/mcp");
  });

  test("OAuth access token issued for previous URL is rejected after public_url changes", async () => {
    const { local, cookie } = await boot();
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";

    const reg = await fetch(`${local}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "ChatGPT", redirect_uris: [redirectUri] }),
    });
    expect(reg.status).toBe(201);
    const { client_id: clientId } = (await reg.json()) as { client_id: string };

    const query = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: "S256",
      scope: "read",
      resource: `${local}/mcp`,
    });
    const authz = await fetch(`${local}/oauth/authorize?${query}`, { redirect: "manual", headers: { cookie } });
    const requestId = new URL(authz.headers.get("location")!, local).searchParams.get("request_id")!;
    const consent = (await (
      await fetch(`${local}/oauth/authorize`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: local, cookie },
        body: JSON.stringify({ request_id: requestId, approve: true, scopes: ["read"] }),
      })
    ).json()) as { redirect: string };
    const code = new URL(consent.redirect).searchParams.get("code")!;
    const tokens = (await (
      await fetch(`${local}/oauth/token`, {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id: clientId,
          redirect_uri: redirectUri,
          code_verifier: verifier,
        }),
      })
    ).json()) as { access_token: string };

    // Token works before the public URL changes.
    const before = await fetch(`${local}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${tokens.access_token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(before.status).toBe(200);

    // Change public URL live.
    const update = await fetch(`${local}/api/v1/config`, {
      method: "PUT",
      headers: { "content-type": "application/json", origin: local, cookie },
      body: JSON.stringify({ key: "server.public_url", value: "https://moved.example.com" }),
    });
    expect(update.status).toBe(200);

    // Old token must now be rejected (audience mismatch).
    const after = await fetch(`${local}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${tokens.access_token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    });
    expect(after.status).toBe(401);
  });

  test("--public-url flag takes precedence over settings.toml and locks the runtime URL", async () => {
    const { local, cookie } = await boot("https://flag.example.com/");

    const overview = (await (await fetch(`${local}/api/v1/overview`, { headers: { cookie } })).json()) as {
      server: { publicUrl: string; mcpUrl: string; publicUrlLocked: boolean };
    };
    expect(overview.server.publicUrl).toBe("https://flag.example.com");
    expect(overview.server.mcpUrl).toBe("https://flag.example.com/mcp");
    expect(overview.server.publicUrlLocked).toBe(true);

    const settings = readSettings();
    setPath(settings, "server.public_url", "https://settings.example.com");
    writeSettings(settings);

    const authMeta = (await (await fetch(`${local}/.well-known/oauth-authorization-server`)).json()) as { issuer: string };
    expect(authMeta.issuer).toBe("https://flag.example.com");
  });
});

describe("TUI Server tab public URL action", () => {
  test("u action validates and saves normalized server.public_url", async () => {
    const setup = await createTestRenderer({ width: 120, height: 36 });
    try {
      const fixture = createScreenContext(setup.renderer, "wide");
      let validationError: string | undefined;
      fixture.answers.prompt = async (options) => {
        validationError = options.validate?.("ftp://invalid.example");
        expect(options.validate?.("https://tui.example.com/")).toBeUndefined();
        return "https://tui.example.com/";
      };
      const uAction = serverScreen.actions?.find((a) => a.keys.includes("u"));
      expect(uAction).toBeDefined();
      await uAction!.run(fixture.ctx);
      expect(validationError).toContain("http:// or https://");
      expect(getPath(readSettings(), "server.public_url")).toBe("https://tui.example.com");
    } finally {
      setup.renderer.destroy();
    }
  });
});

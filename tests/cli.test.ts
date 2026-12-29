/** End-to-end CLI runs in a subprocess with an isolated data directory. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HOME_VARIABLE } from "../src/config/paths.ts";
import { manifest } from "../src/app/manifest.ts";
import { root } from "../src/cli/commands.ts";

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "termfy-cli-"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function run(args: string[], stdin?: string) {
  const proc = Bun.spawn(["bun", "run", "src/main.ts", ...args], {
    cwd: join(import.meta.dir, ".."),
    env: { ...process.env, [HOME_VARIABLE]: dir, NO_COLOR: "1" },
    stdin: stdin === undefined ? "ignore" : new Response(stdin),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  const code = await proc.exited;
  return { code, stdout, stderr };
}

describe("cli", () => {
  test("mcp over stdio keeps stdout for JSON-RPC when output.format is json", async () => {
    await run(["config", "set", "output.format", "json"]);
    try {
      const { code, stdout } = await run(["mcp"], "");
      expect(code).toBe(0);
      expect(stdout).toBe("");
    } finally {
      await run(["config", "unset", "output.format"]);
    }
  });

  test("--version", async () => {
    const r = await run(["--version"]);
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toBe(`${manifest.bin} ${manifest.version}`);
  });

  test("--help lists commands and exit codes", async () => {
    const r = await run(["--help"]);
    expect(r.code).toBe(0);
    for (const c of ["about", "config", "credentials", "mcp", "skill", "tui"]) expect(r.stdout).toContain(c);
    expect(r.stdout).toContain("NO_TTY");
  });

  test("the skeleton registers only its own commands", () => {
    // Derived projects add commands; the template itself ships only these.
    if (manifest.bin !== "termfy") return;
    const names = (root.subcommands ?? []).map((c) => c.name).sort();
    expect(names).toEqual(["about", "completion", "config", "credentials", "doctor", "mcp", "serve", "server", "skill", "tui"]);
  });

  test("no arguments and no TTY prints help and exits with 2", async () => {
    const r = await run([]);
    expect(r.code).toBe(2);
    expect(r.stdout).toContain("Usage");
  });

  test("about --json returns the envelope", async () => {
    const r = await run(["about", "--json"]);
    expect(r.code).toBe(0);
    const json = JSON.parse(r.stdout);
    expect(json.ok).toBe(true);
    expect(json.command).toBe(`${manifest.bin} about`);
    expect(json.data.version).toBe(manifest.version);
  });

  test("config set/get and a config error as JSON", async () => {
    expect((await run(["config", "set", "tui.theme", "day"])).code).toBe(3);
    expect((await run(["config", "set", "tui.theme", "terminal"])).code).toBe(0);
    const get = await run(["config", "get", "tui.theme"]);
    expect(get.stdout.trim()).toBe("terminal");
    const errorJson = await run(["config", "get", "does.not.exist", "--json"]);
    expect(errorJson.code).toBe(3);
    expect(JSON.parse(errorJson.stdout).error.name).toBe("CONFIG");
  });

  test("credentials set via stdin, list and masked get", async () => {
    const set = await run(["credentials", "set", "github.token", "--stdin"], "ghp_abcdefghijklmnop\n");
    expect(set.code).toBe(0);
    const list = await run(["credentials", "list", "--json"]);
    expect(JSON.parse(list.stdout).data.names).toEqual(["github.token"]);
    const get = await run(["credentials", "get", "github.token"]);
    expect(get.stdout.trim()).not.toContain("abcdefghijklmnop");
    const reveal = await run(["credentials", "get", "github.token", "--reveal"]);
    expect(reveal.stdout.trim()).toBe("ghp_abcdefghijklmnop");
    const missing = await run(["credentials", "get", "x.y"]);
    expect(missing.code).toBe(4);
  });

  test("an unknown option exits with 2", async () => {
    const r = await run(["about", "--nothing"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Unknown option");
  });

  test("tui without a TTY exits with 8", async () => {
    const r = await run(["tui"]);
    expect(r.code).toBe(8);
  });

  test("--skill prints the documentation with the generated reference", async () => {
    const r = await run(["--skill"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("# CLI");
    expect(r.stdout).toContain("# MCP");
    expect(r.stdout).toContain(`\`${manifest.bin} credentials set\``);
    const topic = await run(["--skill", "exit-codes", "--json"]);
    expect(JSON.parse(topic.stdout).data.topic).toBe("exit-codes");
  });

  test("--opencli returns a valid document", async () => {
    const r = await run(["--opencli"]);
    const doc = JSON.parse(r.stdout);
    expect(doc.opencli).toBe("0.1");
    expect(doc.command.name).toBe(manifest.bin);
    expect(doc.command.commands.map((c: { name: string }) => c.name)).toContain("credentials");
    expect(doc.command.exitCodes.find((e: { code: number }) => e.code === 0)).toBeTruthy();
  });

  test("mcp --list enumerates tools, resources and prompts", async () => {
    const r = await run(["mcp", "--list", "--json"]);
    expect(r.code).toBe(0);
    const d = JSON.parse(r.stdout).data;
    expect(d.tools.map((t: { name: string }) => t.name)).toEqual(
      expect.arrayContaining(["about", "exit_codes", "skill", "config_list", "config_get", "credentials_status"]),
    );
    expect(d.resources.length).toBeGreaterThanOrEqual(4);
    expect(d.prompts[0].name).toBe("operate");
  });

  test("server user set --generate prints a password once and rejects --stdin together", async () => {
    const both = await run(["server", "user", "set", "admin", "--generate", "--stdin"]);
    expect(both.code).toBe(2);

    const created = await run(["server", "user", "set", "admin", "--generate", "--json"]);
    expect(created.code).toBe(0);
    const createdData = JSON.parse(created.stdout).data;
    expect(createdData.username).toBe("admin");
    expect(createdData.created).toBe(true);
    expect(createdData.password).toHaveLength(24);

    const updated = await run(["server", "user", "set", "admin", "--generate", "--json"]);
    expect(updated.code).toBe(0);
    const updatedData = JSON.parse(updated.stdout).data;
    expect(updatedData.created).toBe(false);
    expect(updatedData.password).toHaveLength(24);
    expect(updatedData.password).not.toBe(createdData.password);

    const viaStdin = await run(["server", "user", "set", "admin", "--stdin", "--json"], "a-strong-password-123\n");
    expect(viaStdin.code).toBe(0);
    expect(JSON.parse(viaStdin.stdout).data).toEqual({ username: "admin", created: false });
  });

  test("server token rotate replaces the token and exits NOT_FOUND on unknown id", async () => {
    const created = await run(["server", "token", "create", "ci", "--scope", "read", "--json"]);
    expect(created.code).toBe(0);
    const oldData = JSON.parse(created.stdout).data;

    const rotated = await run(["server", "token", "rotate", oldData.info.id, "--json"]);
    expect(rotated.code).toBe(0);
    const newData = JSON.parse(rotated.stdout).data;
    expect(newData.replaced).toBe(oldData.info.id);
    expect(newData.info.id).not.toBe(oldData.info.id);
    expect(newData.info.name).toBe("ci");
    expect(newData.info.scopes).toEqual(["read"]);
    expect(newData.token).not.toBe(oldData.token);

    // Without --expires the rotation keeps the original duration; with it, applies the new one.
    const daysLeft = (iso: string) => Math.round((Date.parse(iso) - Date.now()) / 86_400_000);
    const expiring = JSON.parse((await run(["server", "token", "create", "ci30", "--expires", "30", "--json"])).stdout).data;
    const kept = JSON.parse((await run(["server", "token", "rotate", expiring.info.id, "--json"])).stdout).data;
    expect(daysLeft(kept.info.expiresAt)).toBe(30);
    const changed = JSON.parse((await run(["server", "token", "rotate", kept.info.id, "--expires", "90", "--json"])).stdout).data;
    expect(daysLeft(changed.info.expiresAt)).toBe(90);

    const missing = await run(["server", "token", "rotate", "tok_missing", "--json"]);
    expect(missing.code).toBe(6);
  });

  test("server connect exits with SERVER when public_url is not configured and still prints the report", async () => {
    const r = await run(["server", "connect", "--json"]);
    expect(r.code).toBe(10);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.ok).toBe(false);
    expect(parsed.data.checks[0].name).toBe("public-url");
    expect(parsed.data.checks[0].status).toBe("fail");
  });

  test("about returns links in JSON and shows them in text output", async () => {
    const asJson = await run(["about", "--json"]);
    expect(asJson.code).toBe(0);
    const data = JSON.parse(asJson.stdout).data;
    expect(Array.isArray(data.links)).toBe(true);
    expect(data.links.map((l: { label: string }) => l.label)).toEqual(["Promovaweb", "Discord", "WhatsApp"]);
    expect(data.links.every((l: { url: string }) => l.url.startsWith("https://"))).toBe(true);

    const asText = await run(["about"]);
    expect(asText.code).toBe(0);
    expect(asText.stdout).toContain("Promovaweb");
    expect(asText.stdout).toContain("https://promovaweb.com/discord");
  });

  test("config set rejects invalid server.public_url and normalizes valid values", async () => {
    const bad = await run(["config", "set", "server.public_url", "https://user:pass@example.com", "--json"]);
    expect(bad.code).toBe(3);
    expect(JSON.parse(bad.stdout).ok).toBe(false);

    const queryBad = await run(["config", "set", "server.public_url", "https://example.com?x=1", "--json"]);
    expect(queryBad.code).toBe(3);

    const current = await run(["config", "get", "server.public_url", "--json"]);
    expect(current.code).toBe(0);
    expect(JSON.parse(current.stdout).data.value).toBe("");

    const good = await run(["config", "set", "server.public_url", "https://tools.example.com/", "--json"]);
    expect(good.code).toBe(0);
    expect(JSON.parse(good.stdout).data.value).toBe("https://tools.example.com");
  });
});

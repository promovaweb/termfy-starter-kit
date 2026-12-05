/** Exercises agent validation against isolated repositories, including broken configurations. */
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { checkAgents } from "../scripts/check-agents";
const roots: string[] = [];
function write(root: string, path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "termfy-agents-")); roots.push(root);
  write(root, "AGENTS.md", "Rules\n"); symlinkSync("AGENTS.md", join(root, "CLAUDE.md"));
  write(root, ".agents/skills/demo/SKILL.md", "---\nname: demo\ndescription: Test skill\n---\n");
  mkdirSync(join(root, ".claude/skills"), { recursive: true });
  symlinkSync("../../.agents/skills/demo", join(root, ".claude/skills/demo"));
  return root;
}
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
test("accepts shared rules and skills without MCP", () => expect(checkAgents(fixture())).toEqual([]));
test("rejects missing, copied and broken Claude skill links", () => {
  for (const mode of ["missing", "copy", "broken"]) {
    const root = fixture(); rmSync(join(root, ".claude/skills/demo"));
    if (mode === "copy") mkdirSync(join(root, ".claude/skills/demo"));
    if (mode === "broken") symlinkSync("missing", join(root, ".claude/skills/demo"));
    expect(checkAgents(root).length).toBeGreaterThan(0);
  }
});
test("rejects invalid YAML, missing metadata and mismatched names", () => {
  for (const meta of ["name: [", "name: other\ndescription: ok", "name: demo", "name: demo\ndescription: text: invalid"]) {
    const root = fixture(); write(root, ".agents/skills/demo/SKILL.md", `---\n${meta}\n---\n`);
    expect(checkAgents(root).length).toBeGreaterThan(0);
  }
});
test("rules accept equal copies but reject divergent content, broken link and byte boundary", () => {
  const root = fixture(); rmSync(join(root, "CLAUDE.md")); write(root, "CLAUDE.md", "Rules\n");
  expect(checkAgents(root)).toEqual([]);
  write(root, "CLAUDE.md", "Other"); expect(checkAgents(root).length).toBeGreaterThan(0);
  rmSync(join(root, "CLAUDE.md")); symlinkSync("missing", join(root, "CLAUDE.md"));
  expect(checkAgents(root).length).toBeGreaterThan(0);
  rmSync(join(root, "CLAUDE.md")); symlinkSync("AGENTS.md", join(root, "CLAUDE.md"));
  write(root, "AGENTS.md", "é".repeat(12000)); expect(checkAgents(root).length).toBeGreaterThan(0);
  write(root, "AGENTS.md", "a".repeat(23999)); expect(checkAgents(root)).toEqual([]);
});
test("checks all MCP mirrors, arguments, env, plugin manifests and syntax", () => {
  const root = fixture();
  const config = JSON.stringify({ mcpServers: { demo: { command: "/bin/demo", args: ["mcp"] } } });
  write(root, ".mcp.json", config); expect(checkAgents(root).length).toBeGreaterThan(0);
  write(root, ".codex/config.toml", '[mcp_servers.demo]\ncommand = "/bin/demo"\nargs = ["mcp"]\n');
  write(root, ".agents/plugins/demo/mcp_config.json", config);
  expect(checkAgents(root).length).toBeGreaterThan(0);
  write(root, ".agents/plugins/demo/plugin.json", '{"name":"demo"}'); expect(checkAgents(root)).toEqual([]);
  for (const suffix of ['args = ["wrong"]', '[mcp_servers.demo.env]\nEXTRA = "value"']) {
    write(root, ".codex/config.toml", `[mcp_servers.demo]\ncommand = "/bin/demo"\n${suffix}\n`);
    expect(checkAgents(root).length).toBeGreaterThan(0);
  }
  write(root, ".codex/config.toml", "invalid ["); expect(checkAgents(root).length).toBeGreaterThan(0);
});

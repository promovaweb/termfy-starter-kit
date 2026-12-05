/** Validates shared project rules, skill links and MCP parity without writing files. */
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

type Map = Record<string, unknown>;
const object = (value: unknown): value is Map => !!value && typeof value === "object" && !Array.isArray(value);

/** Returns diagnostics for a repository; absent MCP configuration is allowed. */
export function checkAgents(root: string): string[] {
  const errors: string[] = [];
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const attempt = (label: string, fn: () => void) => {
    try { fn(); } catch (error) { errors.push(`${label}: ${error instanceof Error ? error.message : error}`); }
  };
  attempt("rules", () => {
    const agents = read("AGENTS.md");
    if (Buffer.byteLength(agents) >= 24_000) errors.push("AGENTS.md must be smaller than 24000 bytes");
    if (read("CLAUDE.md") !== agents) errors.push("CLAUDE.md must resolve to the same rules as AGENTS.md");
  });
  // Walk only customization roots; resolve links without traversing their targets.
  const walk = (path: string) => {
    if (!existsSync(path)) return;
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      if (entry.isSymbolicLink()) attempt(child, () => { realpathSync(child); });
      else if (entry.isDirectory()) walk(child);
    }
  };
  for (const dir of [".agents", ".claude", ".codex"]) walk(join(root, dir));
  const skills = join(root, ".agents/skills");
  if (!existsSync(skills)) errors.push(".agents/skills missing");
  else for (const name of readdirSync(skills)) {
    attempt(`skill ${name}`, () => {
      const source = join(skills, name);
      const text = readFileSync(join(source, "SKILL.md"), "utf8");
      const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
      if (!match) throw new Error("missing YAML frontmatter");
      const meta = Bun.YAML.parse(match[1]!);
      if (!object(meta) || meta.name !== name || typeof meta.description !== "string" || !meta.description.trim()) {
        throw new Error("frontmatter requires matching name and nonempty description");
      }
      const link = join(root, ".claude/skills", name);
      if (!lstatSync(link).isSymbolicLink() || realpathSync(link) !== realpathSync(source)) {
        throw new Error("Claude skill must link to .agents/skills source");
      }
    });
  }
  attempt("MCP", () => {
    const parseMap = (value: unknown): Map => {
      if (!object(value)) throw new Error("server map must be an object");
      return value;
    };
    const source = existsSync(join(root, ".mcp.json"))
      ? parseMap(JSON.parse(read(".mcp.json")).mcpServers) : {};
    const codexConfig = existsSync(join(root, ".codex/config.toml")) ? Bun.TOML.parse(read(".codex/config.toml")) : {};
    const codex = parseMap(parseMap(codexConfig).mcp_servers ?? {});
    const agy: Map = {};
    const plugins = join(root, ".agents/plugins");
    if (existsSync(plugins)) for (const name of readdirSync(plugins)) {
      const config = `.agents/plugins/${name}/mcp_config.json`;
      if (!existsSync(join(root, config))) continue;
      const manifest = JSON.parse(read(`.agents/plugins/${name}/plugin.json`));
      if (!object(manifest) || manifest.disabled === true) throw new Error(`${name}: invalid or disabled plugin`);
      for (const [key, value] of Object.entries(parseMap(JSON.parse(read(config)).mcpServers))) {
        if (key in agy) throw new Error(`duplicate plugin server: ${key}`);
        agy[key] = value;
      }
    }
    // Transport defaults differ in spelling across clients; compare shared behavior.
    const normalize = (servers: Map): Map => Object.fromEntries(Object.entries(servers).map(([name, raw]) => {
      if (!object(raw)) throw new Error(`${name}: invalid server`);
      const { type, ...config } = raw;
      if (type && type !== "stdio" && type !== "http") throw new Error(`${name}: unsupported transport`);
      return [name, { ...config, ...(config.command ? { args: config.args ?? [], env: config.env ?? {} } : {}) }];
    }));
    if (!isDeepStrictEqual(normalize(source), normalize(codex))) errors.push("MCP servers differ: .mcp.json / Codex");
    if (!isDeepStrictEqual(normalize(source), normalize(agy))) errors.push("MCP servers differ: .mcp.json / Antigravity plugins");
  });
  return errors;
}

if (import.meta.main) {
  const errors = checkAgents(process.cwd());
  for (const error of errors) console.error(`✗ ${error}`);
  if (errors.length) process.exitCode = 1;
  else console.log("✓ Agent rules, skill links, YAML and MCP configurations match");
}

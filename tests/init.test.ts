/**
 * Runs scripts/init.ts on copies of the template files and checks that the
 * binary identity changes while framework references keep the Termfy name,
 * `links` are inherited or cleared with `--no-links`, the sponsor block is
 * stripped from README.md and `brand/sponsors/` is removed.
 */
import { afterAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const dirs: string[] = [];

function makeFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "termfy-init-"));
  dirs.push(dir);
  for (const file of ["package.json", "README.md", "AGENTS.md", "CHANGELOG.md", ".env.example"]) cpSync(join(root, file), join(dir, file));
  mkdirSync(join(dir, "scripts"));
  cpSync(join(root, "scripts/init.ts"), join(dir, "scripts/init.ts"));
  mkdirSync(join(dir, "brand/sponsors"), { recursive: true });
  writeFileSync(join(dir, "brand/sponsors/staycloud.png"), "stub");
  return dir;
}

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

test("init renames the binary, inherits links, removes sponsor block and keeps framework references", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (pkg.termfy?.bin !== "termfy") return; // Only the template itself starts as termfy.
  const dir = makeFixture();
  const run = Bun.spawnSync(["bun", "scripts/init.ts", "--name", "notes", "--title", "Notes"], { cwd: dir });
  expect(run.exitCode).toBe(0);

  const next = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  expect(next.version).toBe("0.1.0");
  expect(next.termfy.bin).toBe("notes");
  expect(next.termfy.repository).toBe("");
  expect(next.repository).toBeUndefined();
  expect(next.termfy.starterKit).toBe(pkg.version);
  expect(next.termfy.links).toEqual(pkg.termfy.links);

  const agents = readFileSync(join(dir, "AGENTS.md"), "utf8");
  expect(agents).toContain("binário `notes`");
  expect(agents).toContain("`termfy-spec`");
  expect(agents).toContain(".agents/skills/termfy-*");
  expect(agents).toContain("promovaweb/termfy");
  expect(agents).not.toMatch(/notes-(spec|init|clispec)|promovaweb\/notes/);

  const readme = readFileSync(join(dir, "README.md"), "utf8");
  expect(readme.split("\n")[0]).toBe("# Notes");
  expect(readme).toContain("`notes about`");
  expect(readme).not.toContain("template-only:start");
  expect(readme).not.toContain("template-only:end");
  expect(readme).not.toContain("brand/sponsors/");
  expect(existsSync(join(dir, "brand/sponsors"))).toBe(false);

  const changelog = readFileSync(join(dir, "CHANGELOG.md"), "utf8");
  expect(changelog).toContain("## [0.1.0]");
  expect(changelog).not.toContain("0.9.");

  // A later rename without --title keeps the title, links and the recorded kit version.
  const rename = Bun.spawnSync(["bun", "scripts/init.ts", "--name", "shopnotes"], { cwd: dir });
  expect(rename.exitCode).toBe(0);
  const renamed = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  expect(renamed.termfy.title).toBe("Notes");
  expect(renamed.termfy.starterKit).toBe(pkg.version);
  expect(renamed.termfy.links).toEqual(pkg.termfy.links);
});

test("init --no-links writes an empty links list", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (pkg.termfy?.bin !== "termfy") return;
  const dir = makeFixture();
  const run = Bun.spawnSync(["bun", "scripts/init.ts", "--name", "notes", "--no-links"], { cwd: dir });
  expect(run.exitCode).toBe(0);

  const next = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  expect(next.termfy.links).toEqual([]);
  expect(existsSync(join(dir, "brand/sponsors"))).toBe(false);
});

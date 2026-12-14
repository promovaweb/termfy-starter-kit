/**
 * Bundle-time macro that embeds the production web build (spec 1.0.0-web-mode, adapted from Mcpfy).
 *
 * `src/server/assets.ts` imports these functions `with { type: "macro" }`,
 * so they run while Bun transpiles or bundles that file, never at request
 * time. `embeddedWebFiles()` reads `dist/web/` (written by
 * `bun run web:build`), skips source maps and returns every file gzipped
 * and base64-encoded, keyed by its URL path (`/index.html`,
 * `/assets/index-<hash>.js`, ...). The result is inlined in the module as
 * a literal object, which is how `bun build --compile` carries the web
 * inside the executable without a generated source file in the repository.
 * Without `dist/web/index.html` both functions report an empty build and
 * `assets.ts` falls back to the HTML import used in development.
 * `WEB_DEV=1` (set by `bun run web:dev`) ignores an existing build, so
 * development always serves the live sources.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(import.meta.dir, "../../dist/web");

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (!name.endsWith(".map")) out.push(full);
  }
  return out;
}

/** True when `dist/web/index.html` exists at bundle time. */
export function hasEmbeddedWeb(): boolean {
  if (process.env.WEB_DEV === "1") return false;
  return existsSync(join(root, "index.html"));
}

/**
 * Files of `dist/web/` as `{ "/<path>": "<base64 of gzip>" }`; empty when
 * the web was not built.
 */
export function embeddedWebFiles(): Record<string, string> {
  if (!hasEmbeddedWeb()) return {};
  const files: Record<string, string> = {};
  for (const full of walk(root, [])) {
    const path = "/" + relative(root, full).split(sep).join("/");
    files[path] = gzipSync(readFileSync(full), { level: 9 }).toString("base64");
  }
  return files;
}

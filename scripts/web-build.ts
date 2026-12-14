/**
 * Production build of the embedded web app (spec 1.0.0-web-mode, adapted
 * from Mcpfy).
 *
 * Bundles `src/web/index.html` with the Bun bundler and Tailwind 4
 * (`bun-plugin-tailwind`) into `dist/web/`: `index.html` keeps its name so
 * the server answers it for every client route; scripts, styles and images
 * get content hashes under `assets/`, cached for a year. `bun run build`
 * runs this first, so `bun build --compile` embeds `dist/web/` through the
 * `src/server/web-embed.ts` macro. URLs are absolute (`publicPath: "/"`)
 * because `index.html` answers nested routes.
 *
 * Usage: `bun run web:build` (`--outdir <dir>` to write elsewhere). Prints
 * one line per file with its size and exits non-zero on failure.
 */
import { rm } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import tailwind from "bun-plugin-tailwind";

const root = resolve(import.meta.dir, "..");
const flag = process.argv.indexOf("--outdir");
const outdir = resolve(root, flag > 0 && process.argv[flag + 1] ? process.argv[flag + 1]! : "dist/web");

await rm(outdir, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [join(root, "src/web/index.html")],
  outdir,
  target: "browser",
  minify: true,
  sourcemap: "linked",
  splitting: true,
  publicPath: "/",
  plugins: [tailwind],
  naming: { entry: "[name].[ext]", chunk: "assets/[name]-[hash].[ext]", asset: "assets/[name]-[hash].[ext]" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

let total = 0;
for (const out of result.outputs.sort((a, b) => a.path.localeCompare(b.path))) {
  total += out.size;
  console.error(`${relative(root, out.path).padEnd(56)} ${(out.size / 1024).toFixed(1).padStart(9)} KiB`);
}
console.error(`web build: ${result.outputs.length} files, ${(total / 1024).toFixed(1)} KiB in ${relative(root, outdir) || "."}`);

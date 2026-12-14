/**
 * Web app handed to the server (spec 1.0.0-web-mode, adapted from Mcpfy).
 *
 * When `dist/web/` exists at bundle time (`bun run web:build`, run by
 * `bun run build` before `bun build --compile`), the `web-embed.ts` macro
 * inlines every built file here and the server answers them from memory.
 * Without a build, development uses the HTML import of `src/web/index.html`:
 * Bun bundles the React app (Tailwind through `bun-plugin-tailwind`, see
 * `bunfig.toml`) on the fly. Only `serve` imports this module, lazily, so
 * the CLI, the TUI and the MCP stdio server never load the web.
 */
import { embeddedWebFiles, hasEmbeddedWeb } from "./web-embed.ts" with { type: "macro" };
import { createEmbeddedWeb, type EmbeddedWeb } from "./web.ts";

/** The embedded build, or the HTML bundle used in development. */
export const webIndex: EmbeddedWeb | Bun.HTMLBundle = hasEmbeddedWeb()
  ? createEmbeddedWeb(embeddedWebFiles())!
  : ((await import("../web/index.html")) as { default: Bun.HTMLBundle }).default;

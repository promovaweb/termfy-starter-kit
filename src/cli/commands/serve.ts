/**
 * `serve` command: starts the web mode (spec 1.0.0-web-mode).
 *
 * One process answers the web app, the HTTP API `/api/v1`, MCP over
 * Streamable HTTP at `/mcp` and the OAuth 2.1 server that lets ChatGPT and
 * claude.ai connect. Address and public URL come from `settings.toml`
 * (`server.*`) unless overridden by options. While no user exists, the
 * one-time setup code goes to stderr; it never reaches stdout or a log.
 * The command returns when the process receives SIGINT or SIGTERM.
 */
import { manifest } from "../../app/manifest.ts";
import { ExitCode } from "../../app/exit-codes.ts";
import { error } from "../../app/errors.ts";
import { authSummary, setupCode } from "../../auth/index.ts";
import { color } from "../format.ts";
import type { Command } from "../registry.ts";

function parsePort(raw: unknown): number | undefined {
  if (raw === undefined || raw === false) return undefined;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw error.usage(`Invalid port: ${String(raw)}. Use 0 to 65535.`);
  return port;
}

function openBrowser(url: string): void {
  const command = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["cmd", "/c", "start", "", url] : ["xdg-open", url];
  try {
    Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
  } catch {
    // Opening the browser is a convenience; the URL is printed anyway.
  }
}

export const serveCommand: Command = {
  name: "serve",
  description: "Start the web mode: web app, HTTP API, MCP over HTTP and OAuth for ChatGPT and claude.ai.",
  longDescription:
    `Defaults come from settings.toml: server.host, server.port and server.public_url.\n` +
    `Set server.public_url to the HTTPS address clients use (a tunnel or reverse proxy) before connecting ChatGPT or claude.ai.\n` +
    `While no user exists, a one-time setup code is printed on stderr; open the web app and create the first user with it.`,
  options: [
    { name: "--host", description: "Address to listen on (default server.host, 127.0.0.1). Use 0.0.0.0 to accept other machines.", argument: { name: "address" } },
    { name: "--port", description: "TCP port (default server.port, derived from the binary name). 0 picks a free port.", argument: { name: "number" } },
    { name: "--public-url", description: "Public base URL used in OAuth metadata and links (default server.public_url).", argument: { name: "url" } },
    { name: "--open", description: "Open the web app in the default browser after starting." },
  ],
  exitCodes: [ExitCode.SERVER, ExitCode.CONFIG],
  examples: [`${manifest.bin} serve`, `${manifest.bin} serve --port 4321 --open`, `${manifest.bin} serve --host 0.0.0.0 --public-url https://tools.example.com`],
  run: async (ctx) => {
    const { startServer } = await import("../../server/index.ts");
    const running = await startServer({
      host: typeof ctx.options.host === "string" ? ctx.options.host : undefined,
      port: parsePort(ctx.options.port),
      publicUrl: typeof ctx.options["public-url"] === "string" ? (ctx.options["public-url"] as string) : undefined,
    });
    const { ctx: server } = running;
    const local = `http://${server.host === "0.0.0.0" || server.host === "::" ? "127.0.0.1" : server.host}:${server.port}`;
    const lines = [
      `${color.ok("●")} ${manifest.title} ${manifest.version} serving on ${local}`,
      `  web app   ${server.publicUrl}`,
      `  MCP       ${server.mcpUrl}`,
      `  API       ${server.publicUrl}/api/v1  (OpenAPI at /api/v1/openapi.json)`,
    ];
    if (authSummary().needsSetup) {
      lines.push("", `  ${color.warn("Setup")}: open ${server.publicUrl}/setup and enter the code ${color.strong(setupCode())}`);
    }
    if (!server.publicUrl.startsWith("https://") && server.host !== "127.0.0.1" && server.host !== "localhost") {
      lines.push("", color.warn("  The public URL is not HTTPS. ChatGPT and claude.ai require HTTPS: set server.public_url behind a tunnel or proxy."));
    }
    ctx.stderr(`${lines.join("\n")}\n\nPress Ctrl+C to stop.\n`);
    if (ctx.options.open === true) openBrowser(server.publicUrl);

    await new Promise<void>((resolve) => {
      const stop = () => resolve();
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    });
    await running.stop();
    return { data: { stopped: true, url: server.publicUrl }, text: "" };
  },
};

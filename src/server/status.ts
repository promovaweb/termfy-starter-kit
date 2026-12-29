/**
 * Status of the web mode shared by `server status`, the `server_status` MCP
 * tool, the TUI Server screen and the API overview (spec 1.0.0-web-mode).
 * It reads settings and the vault and probes `/healthz`; it never returns
 * secrets.
 */
import { manifest } from "../app/manifest.ts";
import { authSummary, type AuthSummary } from "../auth/index.ts";
import { defaultServerPort, getPath, normalizePublicUrl, readSettings } from "../config/settings.ts";
import { localBaseUrl } from "./http.ts";

/** Facts about the configured server and whether it answers. */
export interface ServerStatus {
  host: string;
  port: number;
  publicUrl: string;
  mcpUrl: string;
  /** True when `/healthz` answered with this binary's name. */
  running: boolean;
  /** Version reported by the running server, when it answers. */
  runningVersion: string | null;
  auth: AuthSummary;
}

/** Reads the configured address, probes it and summarizes authentication. */
export async function serverStatus(timeoutMs = 800): Promise<ServerStatus> {
  const settings = readSettings();
  const host = String(getPath(settings, "server.host") ?? "127.0.0.1");
  const port = Number(getPath(settings, "server.port") ?? defaultServerPort());
  const local = localBaseUrl(host, port);
  let publicUrl = local;
  try {
    publicUrl = normalizePublicUrl(String(getPath(settings, "server.public_url") ?? "")) || local;
  } catch {
    publicUrl = (String(getPath(settings, "server.public_url") ?? "") || local).replace(/\/+$/, "");
  }
  let running = false;
  let runningVersion: string | null = null;
  try {
    const response = await fetch(`${local}/healthz`, { signal: AbortSignal.timeout(timeoutMs) });
    const body = (await response.json()) as { name?: string; version?: string };
    running = response.ok && body.name === manifest.bin;
    runningVersion = running ? (body.version ?? null) : null;
  } catch {
    running = false;
  }
  return { host, port, publicUrl, mcpUrl: `${publicUrl}/mcp`, running, runningVersion, auth: authSummary() };
}

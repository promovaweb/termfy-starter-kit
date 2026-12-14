/**
 * Web mode tool (spec 1.0.0-web-mode): `server_status` reports the
 * configured address, whether the server answers and the authentication
 * counts. Read-only; it never returns tokens, hashes or passwords.
 */
import { serverStatus } from "../../server/status.ts";
import type { Registrar } from "../server.ts";

export function registerServerTools({ server, catalog }: Registrar): void {
  catalog.tools.push({ name: "server_status", description: "Address, running state and authentication counts of the web mode." });
  server.registerTool(
    "server_status",
    {
      title: "Web mode status",
      description:
        "Returns host, port, public URL, MCP URL, whether the web server answers and the counts of users, API tokens and OAuth clients. Never returns secrets.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const d = await serverStatus();
      return { content: [{ type: "text", text: JSON.stringify(d, null, 2) }], structuredContent: d as unknown as Record<string, unknown> };
    },
  );
}

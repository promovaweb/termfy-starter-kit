/**
 * Server tab (spec 1.0.0-web-mode): the web mode at a glance.
 *
 * Shows the configured address, whether the server answers, the MCP URL,
 * the access counts, API tokens and OAuth clients, and how to connect
 * ChatGPT or claude.ai. Everything is read from settings.toml and the
 * vault, so the tab works with the server stopped.
 *
 * Actions: `r` probes again; `c` copies the MCP URL; `t` creates an API
 * token and copies it to the clipboard (OSC 52) without ever drawing it;
 * `x` revokes a token; `o` disconnects an OAuth client. Each action also
 * runs from the key bar, the palette and the buttons of the panels.
 */
import { BoxRenderable } from "@opentui/core";
import { manifest } from "../../app/manifest.ts";
import { paths } from "../../config/paths.ts";
import { authSummary, createApiToken, listApiTokens, listOAuthClients, revokeApiToken, revokeOAuthClient, type Scope } from "../../auth/index.ts";
import { serverStatus, type ServerStatus } from "../../server/status.ts";
import { button, dim, heading, keyValueTable, list, scrollPanel } from "../components.ts";
import { controlSpacing } from "../spacing.ts";
import { glyphs } from "../theme.ts";
import type { Screen, ScreenAction, ScreenContext } from "../screen.ts";

/** Last probe result; null while the first probe runs. */
let probe: ServerStatus | null = null;
let probing = false;

function runProbe(ctx: ScreenContext, announce = false): void {
  if (probing) return;
  probing = true;
  void serverStatus()
    .then((status) => {
      const changed = JSON.stringify(status) !== JSON.stringify(probe);
      probe = status;
      if (changed) ctx.refresh();
      if (announce) ctx.notify(status.running ? "Server is running" : "Server is stopped", status.running ? "ok" : "info");
    })
    .finally(() => {
      probing = false;
    });
}

function copy(ctx: ScreenContext, text: string, done: string): boolean {
  try {
    if (ctx.renderer.copyToClipboardOSC52(text)) {
      ctx.notify(done, "ok");
      return true;
    }
  } catch {
    // Falls through to the warning below.
  }
  ctx.notify("This terminal does not accept clipboard writes (OSC 52)", "warn");
  return false;
}

async function createToken(ctx: ScreenContext): Promise<void> {
  const name = await ctx.prompt({ title: "New API token", label: "Name", placeholder: "n8n, ci, laptop", validate: (v) => (v.trim() ? undefined : "Type a name.") });
  if (!name) return;
  const options: Array<{ label: string; scopes: Scope[] }> = [
    { label: "read and write (tools that change data)", scopes: ["read", "write"] },
    { label: "read only", scopes: ["read"] },
    { label: "admin (also manages tokens and settings)", scopes: ["read", "write", "admin"] },
  ];
  const chosen = await ctx.choose({ title: "Permissions", items: options.map((o) => o.label) });
  if (chosen === undefined) return;
  const created = createApiToken(name.trim(), options[chosen]!.scopes, null);
  const copied = copy(ctx, created.token, `Token "${created.info.name}" copied; it is not shown again`);
  if (!copied) {
    revokeApiToken(created.info.id);
    ctx.notify(`Token discarded. Create it with "${manifest.bin} server token create"`, "warn");
  }
  ctx.refresh();
}

async function revokeToken(ctx: ScreenContext): Promise<void> {
  const tokens = listApiTokens();
  if (!tokens.length) return ctx.notify("No API tokens", "info");
  const index = await ctx.choose({ title: "Revoke API token", items: tokens.map((t) => `${t.name} · ${t.prefix}… · ${t.scopes.join(",")}`) });
  if (index === undefined) return;
  const token = tokens[index]!;
  if (!(await ctx.confirm({ title: "Revoke token", message: `Clients using "${token.name}" stop working at once.`, confirmLabel: "Revoke", danger: true }))) return;
  revokeApiToken(token.id);
  ctx.notify(`Token "${token.name}" revoked`, "ok");
  ctx.refresh();
}

async function disconnectClient(ctx: ScreenContext): Promise<void> {
  const clients = listOAuthClients();
  if (!clients.length) return ctx.notify("No OAuth clients", "info");
  const index = await ctx.choose({ title: "Disconnect OAuth client", items: clients.map((c) => `${c.name} · ${c.connected ? "connected" : "not connected"}`) });
  if (index === undefined) return;
  const client = clients[index]!;
  if (!(await ctx.confirm({ title: "Disconnect", message: `${client.name} loses access to /mcp and must connect again.`, confirmLabel: "Disconnect", danger: true }))) return;
  revokeOAuthClient(client.clientId);
  ctx.notify(`${client.name} disconnected`, "ok");
  ctx.refresh();
}

const actions: ScreenAction[] = [
  { keys: ["r"], description: "check again", icon: "refresh", run: (ctx) => runProbe(ctx, true) },
  { keys: ["c"], description: "copy MCP URL", icon: "copy", run: (ctx) => void copy(ctx, probe?.mcpUrl ?? "", "MCP URL copied") },
  { keys: ["t"], description: "new token", icon: "vault", run: createToken },
  { keys: ["x"], description: "revoke token", icon: "close", hidden: true, run: revokeToken },
  { keys: ["o"], description: "disconnect client", icon: "agent", hidden: true, run: disconnectClient },
];

export const serverScreen: Screen = {
  id: "server",
  title: "Server",
  icon: "link",
  description: "Web mode: address, MCP URL, API tokens and OAuth clients",
  actions,
  watch: () => [paths.settings(), paths.credentials()],
  onEnter: (ctx) => runProbe(ctx),
  mount(ctx) {
    const { renderer, theme } = ctx;
    const space = ctx.space;
    const compact = ctx.layout() === "compact";
    // Short terminals drop the Connect panel and the web app row; the key
    // bar, the help box and the palette still reach every action.
    const tall = renderer.height >= 30;
    const auth = authSummary();
    const tokens = listApiTokens();
    const clients = listOAuthClients();
    const s = probe;
    ctx.status(s ? (s.running ? `running · ${s.publicUrl}` : "stopped") : "checking…");

    const rootBox = new BoxRenderable(renderer, { flexDirection: "column", flexGrow: 1, gap: space.gapY, minHeight: 0 });
    // Fixed height, like Overview, so the lists below keep their space.
    const top = new BoxRenderable(renderer, { flexDirection: "row", gap: space.gapX, height: tall ? 9 : 8, flexShrink: 0 });

    const state = scrollPanel(renderer, theme, { title: "Server", flexGrow: 1, active: true });
    state.add(keyValueTable(renderer, theme, [
      ["State", s ? (s.running ? `${glyphs.ok} running${s.runningVersion ? ` v${s.runningVersion}` : ""}` : `${glyphs.bullet} stopped`) : `${glyphs.bullet} checking`, s?.running ? theme.ok : theme.textDim],
      ["Listen", s ? `${s.host}:${s.port}` : "…"],
      ...(tall ? ([["Web app", s?.publicUrl ?? "…"]] as Array<[string, string]>) : []),
      ["MCP", s?.mcpUrl ?? "…"],
    ]));
    top.add(state);

    const access = scrollPanel(renderer, theme, { title: "Access", flexGrow: 1 });
    access.add(keyValueTable(renderer, theme, [
      ["Users", auth.needsSetup ? `${glyphs.warn} no user yet` : String(auth.users), auth.needsSetup ? theme.warn : theme.text],
      ["Tokens", String(auth.apiTokens)],
      ["Clients", `${auth.connectedClients} of ${auth.oauthClients} connected`, auth.connectedClients ? theme.ok : theme.textDim],
    ]));
    top.add(access);
    rootBox.add(top);

    const lists = new BoxRenderable(renderer, { flexDirection: "row", gap: space.gapX, flexGrow: 1, minHeight: 3 });
    const tokenPanel = scrollPanel(renderer, theme, { title: "API tokens", flexGrow: 1 });
    if (tokens.length) tokenPanel.add(list(renderer, theme, tokens.map((t) => `${t.name}  ${t.prefix}…  ${t.scopes.join(",")}`), glyphs.bullet));
    else tokenPanel.add(dim(renderer, theme, "No tokens. Press t to create one."));
    lists.add(tokenPanel);
    const clientPanel = scrollPanel(renderer, theme, { title: "OAuth clients", flexGrow: 1 });
    if (clients.length) clientPanel.add(list(renderer, theme, clients.map((c) => `${c.connected ? glyphs.ok : glyphs.bullet} ${c.name}  ${c.scopes.join(",") || "-"}`), ""));
    else clientPanel.add(dim(renderer, theme, "No clients yet. Connect ChatGPT or claude.ai to the MCP URL."));
    lists.add(clientPanel);
    rootBox.add(lists);

    if (!tall) return rootBox;
    const connect = scrollPanel(renderer, theme, { title: "Connect", flexGrow: 0, height: 9 });
    if (!compact) connect.add(heading(renderer, theme, "CHATGPT AND CLAUDE.AI"));
    connect.add(list(renderer, theme, [
      `${manifest.bin} serve  ${glyphs.arrow} start the server`,
      `config set server.public_url https://…  ${glyphs.arrow} HTTPS address of a tunnel or proxy`,
      `add the MCP URL as a connector; the browser asks you to log in and allow`,
    ], glyphs.arrow));
    const controls = new BoxRenderable(renderer, { flexDirection: "row", gap: compact ? controlSpacing.gap : space.gapX, flexShrink: 0, height: 1 });
    controls.add(button(renderer, theme, { key: "c", label: "copy MCP URL", onPress: () => void copy(ctx, probe?.mcpUrl ?? "", "MCP URL copied") }));
    controls.add(button(renderer, theme, { key: "t", label: "new token", onPress: () => void createToken(ctx) }));
    controls.add(button(renderer, theme, { key: "r", label: "check again", onPress: () => runProbe(ctx, true) }));
    connect.add(controls);
    rootBox.add(connect);
    return rootBox;
  },
};

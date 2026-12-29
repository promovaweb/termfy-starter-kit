/**
 * Server tab (spec 1.0.0-web-mode, trimmed in 1.1.0): the web mode at a glance.
 *
 * Shows the configured address, whether the server answers, the MCP URL,
 * the access counts and how to connect ChatGPT or claude.ai. Everything is
 * read from settings.toml and the vault, so the tab works with the server
 * stopped. Users, API tokens and OAuth connections are managed in the
 * Access tab.
 *
 * Actions: `u` edits the public URL; `r` probes again; `c` copies the MCP
 * URL; `a` opens the Access tab. Each action also runs from the key bar,
 * the palette and the buttons of the panels.
 */
import { BoxRenderable } from "@opentui/core";
import { manifest } from "../../app/manifest.ts";
import { paths } from "../../config/paths.ts";
import { getPath, normalizePublicUrl, readSettings, setPath, writeSettings } from "../../config/settings.ts";
import { authSummary } from "../../auth/index.ts";
import { serverStatus, type ServerStatus } from "../../server/status.ts";
import { button, heading, keyValueTable, list, scrollPanel } from "../components.ts";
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

/** Opens the Access tab, where users, tokens and connections are managed. */
function openAccess(ctx: ScreenContext): void {
  ctx.goTo("access");
}

/** Edits `server.public_url` through `ctx.prompt` using the shared URL validator. */
async function editPublicUrl(ctx: ScreenContext): Promise<void> {
  try {
    const settings = readSettings();
    const initial = String(getPath(settings, "server.public_url") ?? "");
    const text = await ctx.prompt({
      title: "Public URL",
      label: "URL (empty for local address)",
      initial,
      validate: (input) => {
        try {
          normalizePublicUrl(input);
        } catch (e) {
          return e instanceof Error ? e.message : "Invalid public URL";
        }
      },
    });
    if (text === undefined) return;
    const normalized = normalizePublicUrl(text);
    setPath(settings, "server.public_url", normalized);
    writeSettings(settings);
    ctx.notify(normalized ? "Public URL saved" : "Public URL cleared", "ok");
    runProbe(ctx);
    ctx.refresh();
  } catch (e) {
    ctx.notify(e instanceof Error ? e.message : "Could not save public URL", "error");
  }
}

const actions: ScreenAction[] = [
  { keys: ["u"], description: "public URL", icon: "link", run: editPublicUrl },
  { keys: ["r"], description: "check again", icon: "refresh", run: (ctx) => runProbe(ctx, true) },
  { keys: ["c"], description: "copy MCP URL", icon: "copy", run: (ctx) => void copy(ctx, probe?.mcpUrl ?? "", "MCP URL copied") },
  { keys: ["a"], description: "manage access", icon: "vault", run: openAccess },
];

export const serverScreen: Screen = {
  id: "server",
  title: "Server",
  icon: "link",
  description: "Web mode: address, state, MCP URL, access counts and how to connect",
  actions,
  watch: () => [paths.settings(), paths.credentials()],
  onEnter: (ctx) => runProbe(ctx),
  mount(ctx) {
    const { renderer, theme } = ctx;
    const space = ctx.space;
    const compact = ctx.layout() === "compact";
    // Short terminals drop the web app row; the MCP URL stays.
    const tall = renderer.height >= 30;
    const auth = authSummary();
    const s = probe;
    ctx.status(s ? (s.running ? `running · ${s.publicUrl}` : "stopped") : "checking…");

    const rootBox = new BoxRenderable(renderer, { flexDirection: "column", flexGrow: 1, gap: space.gapY, minHeight: 0 });
    // Fixed height, like Overview, so the Connect panel below keeps its space.
    const top = new BoxRenderable(renderer, { flexDirection: "row", gap: space.gapX, height: compact ? (tall ? 8 : 7) : tall ? 10 : 9, flexShrink: 0 });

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
    access.add(button(renderer, theme, { key: "a", label: "manage access", onPress: () => openAccess(ctx) }));
    top.add(access);
    rootBox.add(top);

    const connect = scrollPanel(renderer, theme, { title: "Connect", flexGrow: 1 });
    if (!compact) connect.add(heading(renderer, theme, "CHATGPT AND CLAUDE.AI"));
    connect.add(list(renderer, theme, [
      `${manifest.bin} serve  ${glyphs.arrow} start the server`,
      `config set server.public_url https://…  ${glyphs.arrow} HTTPS address of a tunnel or proxy`,
      `${manifest.bin} server connect  ${glyphs.arrow} check that ChatGPT and claude.ai can reach it`,
      `add the MCP URL as a connector; the browser asks you to log in and allow`,
    ], glyphs.arrow));
    const controls = new BoxRenderable(renderer, { flexDirection: "row", gap: compact ? controlSpacing.gap : space.gapX, flexShrink: 0, height: 1 });
    controls.add(button(renderer, theme, { key: "u", label: "public URL", onPress: () => void editPublicUrl(ctx) }));
    controls.add(button(renderer, theme, { key: "c", label: "copy MCP URL", onPress: () => void copy(ctx, probe?.mcpUrl ?? "", "MCP URL copied") }));
    controls.add(button(renderer, theme, { key: "a", label: "manage access", onPress: () => openAccess(ctx) }));
    controls.add(button(renderer, theme, { key: "r", label: "check again", onPress: () => runProbe(ctx, true) }));
    connect.add(controls);
    rootBox.add(connect);
    return rootBox;
  },
};

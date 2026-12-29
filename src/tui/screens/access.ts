/**
 * Access tab (spec 1.1.0): who can reach the web mode, managed from the terminal.
 *
 * Three panels read from the encrypted vault (`@auth/` entries):
 *
 * - Users: name, creation and last login. `a` creates a user, `p` changes the
 *   password of the selected user, `d` removes it. Removing the last user
 *   warns that the server goes back to first access, with a setup code.
 * - API tokens: name, prefix, scopes, expiry and last use. `a` creates a
 *   token (name, scopes and expiry: none, 30, 90 or 365 days), `o` rotates
 *   the selected token, `d` revokes it.
 * - Connections: OAuth client, state, scopes and last use. `d` disconnects.
 *
 * `a` and `d` act on the panel in focus; `p` and `o` always act on the
 * selected user and token. `u`, `t` and `c` focus a panel; Tab and
 * Shift+Tab walk the panel switches, the rows and the buttons; ↑ ↓ j k move
 * in the list in focus. Remove, revoke, rotate and disconnect ask for
 * confirmation, and a confirmed action applies to the item the dialog
 * showed, even when the list changes while it is open.
 *
 * New passwords ask first: generate a strong one or type it twice. A
 * generated password and a new or rotated token go to `ctx.secret`, hidden
 * until `v`; they never enter a panel. A failed vault write becomes an error
 * toast. The tab watches the vault, so changes made by the CLI or the web
 * app refresh it, keeping the panel and the selection when the item still
 * exists.
 *
 * Composition by band: with 30 rows or more and 80 columns or more, Users
 * and Connections share the top strip and API tokens takes the bottom one.
 * Shorter or narrower terminals show one panel at a time under a row of
 * panel switches; Enter or a click on a switch shows its panel, and Tab goes
 * on to the rows and buttons of the panel on screen.
 */
import { BoxRenderable, TextAttributes, TextRenderable, t, type Renderable } from "@opentui/core";
import {
  PASSWORD_MIN,
  createApiToken,
  createUser,
  generatePassword,
  isValidUsername,
  listApiTokens,
  listOAuthClients,
  listUsers,
  removeUser,
  revokeApiToken,
  revokeOAuthClient,
  rotateApiToken,
  setPassword,
  type ApiTokenInfo,
  type OAuthClientInfo,
  type Scope,
  type UserInfo,
} from "../../auth/index.ts";
import { manifest } from "../../app/manifest.ts";
import { paths } from "../../config/paths.ts";
import { button, dim, panel, stateView, table } from "../components.ts";
import { shortcutBadge } from "../icons.ts";
import { clickable } from "../pointer.ts";
import { controlSpacing } from "../spacing.ts";
import type { Screen, ScreenAction, ScreenContext } from "../screen.ts";

/** The three panels, in Tab order. */
export type AccessPanel = "users" | "tokens" | "clients";
const PANELS: readonly AccessPanel[] = ["users", "tokens", "clients"];
const TITLES: Record<AccessPanel, string> = { users: "Users", tokens: "API tokens", clients: "Connections" };
const PANEL_KEYS: Record<AccessPanel, string> = { users: "u", tokens: "t", clients: "c" };

/** Validity choices of a new API token, in days (null: never expires). */
export const TOKEN_VALIDITY: ReadonlyArray<{ label: string; days: number | null }> = [
  { label: "No expiry", days: null },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "365 days", days: 365 },
];

/** Scope choices of a new API token. */
export const TOKEN_SCOPES: ReadonlyArray<{ label: string; scopes: Scope[] }> = [
  { label: "read and write (tools that change data)", scopes: ["read", "write"] },
  { label: "read only", scopes: ["read"] },
  { label: "admin (also manages tokens and settings)", scopes: ["read", "write", "admin"] },
];

/** First option of the password dialog: generate. Second: type twice. */
export const PASSWORD_CHOICES = ["Generate a strong password", "Type a password"] as const;

/** Short date for the panels: `2026-12-29`, or the fallback when absent. */
function day(value: string | null, fallback = "never"): string {
  return value ? value.slice(0, 10) : fallback;
}

/** Message of an unknown failure, for the error toast. */
function failure(error: unknown, action: string): string {
  const detail = error instanceof Error ? error.message : String(error);
  return `${action} failed: ${detail}`;
}

/** Creates an independent Access screen; each mount of the TUI gets its own state. */
export function createAccessScreen(): Screen {
  let focused: AccessPanel = "users";
  const selected: Record<AccessPanel, string> = { users: "", tokens: "", clients: "" };
  let users: UserInfo[] = [];
  let tokens: ApiTokenInfo[] = [];
  let clients: OAuthClientInfo[] = [];
  let grids: Partial<Record<AccessPanel, ReturnType<typeof table>>> = {};
  let setFocus: (panel: AccessPanel) => void = (panel) => {
    focused = panel;
  };

  const selectedUser = () => users.find((u) => u.username === selected.users);
  const selectedToken = () => tokens.find((tk) => tk.id === selected.tokens);
  const selectedClient = () => clients.find((c) => c.clientId === selected.clients);

  /** Asks for a new password: generated (first option) or typed twice. Undefined on cancel. */
  async function askPassword(ctx: ScreenContext, username: string): Promise<{ password: string; generated: boolean } | undefined> {
    const how = await ctx.choose({ title: `Password for ${username}`, items: PASSWORD_CHOICES });
    if (how === undefined) return undefined;
    if (how === 0) return { password: generatePassword(), generated: true };
    const first = await ctx.prompt({
      title: `Password for ${username}`,
      label: `Password (at least ${PASSWORD_MIN} characters)`,
      secret: true,
      validate: (v) => (v.length >= PASSWORD_MIN ? (v.length > 256 ? "Use at most 256 characters." : undefined) : `Use at least ${PASSWORD_MIN} characters.`),
    });
    if (first === undefined) return undefined;
    const second = await ctx.prompt({
      title: `Password for ${username}`,
      label: "Type the password again",
      secret: true,
      validate: (v) => (v === first ? undefined : "The passwords do not match."),
    });
    if (second === undefined) return undefined;
    if (second !== first) {
      ctx.notify("The passwords do not match. Nothing changed.", "error");
      return undefined;
    }
    return { password: first, generated: false };
  }

  /** Shows a generated password once, then forgets it. */
  async function revealPassword(ctx: ScreenContext, username: string, password: string): Promise<void> {
    await ctx.secret({ title: `Password for ${username}`, message: `Generated password of "${username}" for the web app login.`, value: password });
  }

  async function newUser(ctx: ScreenContext): Promise<void> {
    setFocus("users");
    const existing = new Set(users.map((u) => u.username));
    const input = await ctx.prompt({
      title: "New user",
      label: "Username",
      placeholder: "alice",
      validate: (v) => {
        const name = v.trim().toLowerCase();
        if (!isValidUsername(name)) return "Use 2 to 32 lower-case letters, digits, dot, hyphen or underscore.";
        if (existing.has(name)) return `User "${name}" already exists. Press p to change the password.`;
        return undefined;
      },
    });
    if (input === undefined) return;
    const username = input.trim().toLowerCase();
    const answer = await askPassword(ctx, username);
    if (!answer) return;
    try {
      createUser(username, answer.password);
    } catch (error) {
      return ctx.notify(failure(error, "Creating the user"), "error");
    }
    selected.users = username;
    ctx.refresh();
    ctx.notify(`User "${username}" created`, "ok");
    if (answer.generated) await revealPassword(ctx, username, answer.password);
  }

  async function changePassword(ctx: ScreenContext): Promise<void> {
    setFocus("users");
    const user = selectedUser();
    if (!user) return ctx.notify("No user selected. Press a to create one.", "info");
    const username = user.username;
    const answer = await askPassword(ctx, username);
    if (!answer) return;
    try {
      setPassword(username, answer.password);
    } catch (error) {
      return ctx.notify(failure(error, "Changing the password"), "error");
    }
    ctx.refresh();
    ctx.notify(`Password of "${username}" changed`, "ok");
    if (answer.generated) await revealPassword(ctx, username, answer.password);
  }

  async function removeSelectedUser(ctx: ScreenContext): Promise<void> {
    const user = selectedUser();
    if (!user) return ctx.notify("No user selected", "info");
    const username = user.username;
    const confirmRemoval = (last: boolean) =>
      ctx.confirm({
        title: last ? "Remove the last user" : "Remove user",
        message: last
          ? `"${username}" is the last user. The server goes back to first access: "${manifest.bin} serve" prints a setup code and the web app asks for a new user.`
          : `"${username}" can no longer log in to the web app.`,
        confirmLabel: "Remove",
        danger: true,
      });
    const warned = users.length === 1;
    if (!(await confirmRemoval(warned))) return;
    let last: boolean;
    try {
      // Another process may have removed the others while the dialog was open.
      const current = listUsers();
      if (!warned && current.length === 1 && current[0]!.username === username && !(await confirmRemoval(true))) return;
      if (!removeUser(username)) return ctx.notify(`User "${username}" no longer exists`, "warn");
      last = listUsers().length === 0;
    } catch (error) {
      return ctx.notify(failure(error, "Removing the user"), "error");
    }
    ctx.refresh();
    ctx.notify(last ? `User "${username}" removed. The server is back to first access.` : `User "${username}" removed`, "ok");
  }

  async function newToken(ctx: ScreenContext): Promise<void> {
    setFocus("tokens");
    const name = await ctx.prompt({ title: "New API token", label: "Name", placeholder: "n8n, ci, laptop", validate: (v) => (v.trim() ? (v.trim().length > 80 ? "Use at most 80 characters." : undefined) : "Type a name.") });
    if (name === undefined) return;
    const scope = await ctx.choose({ title: "Permissions", items: TOKEN_SCOPES.map((o) => o.label) });
    if (scope === undefined) return;
    const validity = await ctx.choose({ title: "Validity", items: TOKEN_VALIDITY.map((o) => o.label) });
    if (validity === undefined) return;
    const days = TOKEN_VALIDITY[validity]!.days;
    let created;
    try {
      created = createApiToken(name.trim(), TOKEN_SCOPES[scope]!.scopes, days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString());
    } catch (error) {
      return ctx.notify(failure(error, "Creating the token"), "error");
    }
    selected.tokens = created.info.id;
    ctx.refresh();
    await ctx.secret({ title: `Token ${created.info.name}`, message: `API token "${created.info.name}" for Authorization: Bearer.`, value: created.token });
  }

  async function rotateToken(ctx: ScreenContext): Promise<void> {
    setFocus("tokens");
    const token = selectedToken();
    if (!token) return ctx.notify("No API token selected. Press a to create one.", "info");
    const { id, name: label } = token;
    if (!(await ctx.confirm({ title: "Rotate token", message: `A new value replaces "${label}". Clients using the current value stop working at once; name and scopes stay.`, confirmLabel: "Rotate", danger: true }))) return;
    let rotated;
    try {
      rotated = rotateApiToken(id);
    } catch (error) {
      return ctx.notify(failure(error, "Rotating the token"), "error");
    }
    selected.tokens = rotated.info.id;
    ctx.refresh();
    await ctx.secret({ title: `Token ${rotated.info.name}`, message: `New value of API token "${rotated.info.name}". The old value no longer works.`, value: rotated.token });
  }

  async function revokeSelectedToken(ctx: ScreenContext): Promise<void> {
    const token = selectedToken();
    if (!token) return ctx.notify("No API token selected", "info");
    const { id, name: label } = token;
    if (!(await ctx.confirm({ title: "Revoke token", message: `Clients using "${label}" stop working at once.`, confirmLabel: "Revoke", danger: true }))) return;
    try {
      if (!revokeApiToken(id)) return ctx.notify(`Token "${label}" no longer exists`, "warn");
    } catch (error) {
      return ctx.notify(failure(error, "Revoking the token"), "error");
    }
    ctx.refresh();
    ctx.notify(`Token "${label}" revoked`, "ok");
  }

  async function disconnectSelected(ctx: ScreenContext): Promise<void> {
    const client = selectedClient();
    if (!client) return ctx.notify("No connection selected", "info");
    const { clientId, name: label } = client;
    if (!(await ctx.confirm({ title: "Disconnect", message: `${label} loses access to /mcp and must connect again.`, confirmLabel: "Disconnect", danger: true }))) return;
    try {
      if (!revokeOAuthClient(clientId)) return ctx.notify(`${label} is no longer registered`, "warn");
    } catch (error) {
      return ctx.notify(failure(error, "Disconnecting"), "error");
    }
    ctx.refresh();
    ctx.notify(`${label} disconnected`, "ok");
  }

  /** `a`: creates in the panel in focus. */
  function create(ctx: ScreenContext): Promise<void> | void {
    if (focused === "tokens") return newToken(ctx);
    if (focused === "clients") return ctx.notify("ChatGPT and claude.ai connect by themselves: add the MCP URL from the Server tab as a connector.", "info");
    return newUser(ctx);
  }

  /** `d`: removes, revokes or disconnects in the panel in focus. */
  function remove(ctx: ScreenContext): Promise<void> {
    if (focused === "tokens") return revokeSelectedToken(ctx);
    if (focused === "clients") return disconnectSelected(ctx);
    return removeSelectedUser(ctx);
  }

  const actions: ScreenAction[] = [
    { keys: ["a"], description: "new", icon: "vault", run: create },
    { keys: ["p"], description: "password", icon: "settings", run: changePassword },
    { keys: ["o"], description: "rotate", icon: "refresh", run: rotateToken },
    { keys: ["d", "delete"], description: "remove", icon: "close", run: remove },
    { keys: ["r"], description: "reload", icon: "refresh", run: (ctx) => ctx.refresh() },
    { keys: ["u"], description: "focus users", icon: "select", hidden: true, run: () => setFocus("users") },
    { keys: ["t"], description: "focus API tokens", icon: "select", hidden: true, run: () => setFocus("tokens") },
    { keys: ["c"], description: "focus connections", icon: "select", hidden: true, run: () => setFocus("clients") },
    { keys: ["up", "k"], description: "previous item", icon: "select", hidden: true, run: () => grids[focused]?.move(-1) },
    { keys: ["down", "j"], description: "next item", icon: "select", hidden: true, run: () => grids[focused]?.move(1) },
  ];

  return {
    id: "access",
    title: "Access",
    icon: "user",
    description: "Web mode access: users, API tokens and OAuth connections",
    actions,
    watch: () => [paths.credentials(), paths.masterKey()],
    mount(ctx) {
      const { renderer, theme, icons } = ctx;
      const space = ctx.space;
      grids = {};
      try {
        users = listUsers();
        tokens = listApiTokens();
        clients = listOAuthClients();
      } catch (error) {
        users = [];
        tokens = [];
        clients = [];
        ctx.status("Vault unavailable");
        ctx.notify(error instanceof Error ? error.message : "Could not open the vault", "error");
        setFocus = (panel) => {
          focused = panel;
        };
        return stateView(renderer, theme, icons, {
          kind: "error",
          title: "Unable to open the vault",
          message: "Check credentials.json and the master key.",
          action: { key: "r", label: "reload", onPress: ctx.refresh },
        });
      }
      // Keep the selection when the item still exists; otherwise the first one.
      selected.users = users.find((u) => u.username === selected.users)?.username ?? users[0]?.username ?? "";
      selected.tokens = tokens.find((tk) => tk.id === selected.tokens)?.id ?? tokens[0]?.id ?? "";
      selected.clients = clients.find((c) => c.clientId === selected.clients)?.clientId ?? clients[0]?.clientId ?? "";
      const connected = clients.filter((c) => c.connected).length;
      ctx.status(`${users.length} user${users.length === 1 ? "" : "s"} · ${tokens.length} token${tokens.length === 1 ? "" : "s"} · ${connected}/${clients.length} connected`);

      const strips = ctx.layout() !== "compact" && renderer.height >= 30;
      const root = new BoxRenderable(renderer, { flexDirection: "column", flexGrow: 1, gap: space.gapY, minHeight: 0 });
      const cards = {} as Record<AccessPanel, ReturnType<typeof panel>>;
      const chips: Array<{ panel: AccessPanel; text: TextRenderable }> = [];

      const paint = () => {
        for (const id of PANELS) {
          const card = cards[id];
          if (!card) continue;
          card.body.borderColor = id === focused ? theme.borderActive : theme.border;
          if (!strips) card.visible = id === focused;
        }
        for (const chip of chips) {
          const on = chip.panel === focused;
          chip.text.fg = on ? theme.accent : theme.text;
          chip.text.attributes = on ? TextAttributes.BOLD : TextAttributes.NONE;
        }
      };
      setFocus = (next) => {
        focused = next;
        paint();
      };

      if (!strips) {
        const row = new BoxRenderable(renderer, { flexDirection: "row", gap: controlSpacing.gap, height: 1, flexShrink: 0 });
        const counts: Record<AccessPanel, number> = { users: users.length, tokens: tokens.length, clients: clients.length };
        for (const id of PANELS) {
          const item = new BoxRenderable(renderer, { flexDirection: "row", flexShrink: 0 });
          item.add(new TextRenderable(renderer, { content: t`${shortcutBadge(PANEL_KEYS[id], theme)}`, fg: theme.accent, attributes: TextAttributes.BOLD, selectable: false }));
          const text = new TextRenderable(renderer, { content: ` ${TITLES[id]} ${counts[id]}`, fg: theme.text, selectable: false });
          item.add(text);
          // Focus alone must not switch: Tab would hide the panel before reaching its rows.
          clickable(renderer, item, { onClick: () => setFocus(id), onHover: (inside) => { text.fg = inside ? theme.accent : id === focused ? theme.accent : theme.text; } });
          row.add(item);
          chips.push({ panel: id, text });
        }
        root.add(row);
      }

      let building = true;
      /** Builds one panel: a table (or an empty state) and its buttons. */
      const build = <T,>(
        id: AccessPanel,
        rows: T[],
        options: {
          key: (item: T) => string;
          columns: Parameters<typeof table>[2]["columns"];
          cells: (item: T) => Record<string, string>;
          empty: string;
          buttons: Array<{ key: string; label: string; run: () => void }>;
          activate?: () => void;
        },
      ) => {
        const card = panel(renderer, theme, { title: `${TITLES[id]}  ${rows.length}`, flexGrow: 1 });
        cards[id] = card;
        if (rows.length) {
          const cellRows = rows.map(options.cells);
          // Sorting reorders cellRows in place, so map each row object back to its item.
          const itemOf = new Map(cellRows.map((cells, i) => [cells, rows[i]!]));
          const grid = table(renderer, theme, {
            columns: options.columns,
            rows: cellRows,
            onSelect: (index) => {
              const item = itemOf.get(cellRows[index]!);
              if (item) selected[id] = options.key(item);
              // The initial selection of each table must not move the focus.
              if (!building && focused !== id) setFocus(id);
            },
            onActivate: options.activate,
          });
          grid.select(Math.max(0, rows.findIndex((r) => options.key(r) === selected[id])));
          grids[id] = grid;
          card.add(grid.box);
        } else {
          card.add(dim(renderer, theme, options.empty));
          card.add(new BoxRenderable(renderer, { flexGrow: 1 }));
        }
        const controls = new BoxRenderable(renderer, { flexDirection: "row", gap: controlSpacing.gap, height: 1, flexShrink: 0 });
        for (const b of options.buttons) {
          const node: Renderable = button(renderer, theme, {
            key: b.key,
            label: b.label,
            onPress: () => {
              setFocus(id);
              b.run();
            },
          });
          node.on("focused", () => {
            if (focused !== id) setFocus(id);
          });
          controls.add(node);
        }
        card.add(controls);
        return card;
      };

      const run = (fn: (c: ScreenContext) => Promise<void> | void) => () => {
        const result = fn(ctx);
        if (result instanceof Promise) result.catch((error) => ctx.notify(failure(error, "The action"), "error"));
      };

      const usersCard = build("users", users, {
        key: (u) => u.username,
        columns: [{ key: "user", title: "User" }, { key: "created", title: "Created" }, { key: "login", title: "Last login" }],
        cells: (u) => ({ user: u.username, created: day(u.createdAt), login: day(u.lastLoginAt) }),
        empty: `No users yet. Press a to create one; until then "${manifest.bin} serve" prints a setup code.`,
        buttons: [
          { key: "a", label: "new", run: run(newUser) },
          { key: "p", label: "password", run: run(changePassword) },
          { key: "d", label: "remove", run: run(removeSelectedUser) },
        ],
        activate: run(changePassword),
      });
      const tokensCard = build("tokens", tokens, {
        key: (tk) => tk.id,
        columns: [{ key: "name", title: "Name" }, { key: "prefix", title: "Prefix" }, { key: "scopes", title: "Scopes" }, { key: "expires", title: "Expires" }, { key: "used", title: "Last used" }],
        cells: (tk) => ({ name: tk.name, prefix: `${tk.prefix}…`, scopes: tk.scopes.join(","), expires: day(tk.expiresAt, "no expiry"), used: day(tk.lastUsedAt) }),
        empty: "No API tokens. Press a to create one for n8n, scripts or CI.",
        buttons: [
          { key: "a", label: "new", run: run(newToken) },
          { key: "o", label: "rotate", run: run(rotateToken) },
          { key: "d", label: "revoke", run: run(revokeSelectedToken) },
        ],
      });
      const clientsCard = build("clients", clients, {
        key: (c) => c.clientId,
        columns: [{ key: "client", title: "Client" }, { key: "state", title: "State" }, { key: "scopes", title: "Scopes" }, { key: "used", title: "Last used" }],
        cells: (c) => ({ client: c.name, state: c.connected ? "connected" : "not connected", scopes: c.scopes.join(",") || "-", used: day(c.lastUsedAt) }),
        empty: "No connections. Add the MCP URL from the Server tab as a connector in ChatGPT or claude.ai.",
        buttons: [{ key: "d", label: "disconnect", run: run(disconnectSelected) }],
      });

      building = false;
      if (strips) {
        const top = new BoxRenderable(renderer, { flexDirection: "row", gap: space.gapX, flexGrow: 1, flexBasis: 0, minHeight: 0 });
        top.add(usersCard);
        top.add(clientsCard);
        root.add(top);
        root.add(tokensCard);
        tokensCard.flexBasis = 0;
      } else {
        root.add(usersCard);
        root.add(tokensCard);
        root.add(clientsCard);
      }
      paint();
      return root;
    },
  };
}

/** Default Access tab registered by the shell. */
export const accessScreen = createAccessScreen();

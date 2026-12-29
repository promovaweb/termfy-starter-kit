/**
 * `server` command: status and access control of the web mode
 * (spec 1.0.0-web-mode). Everything lives in the encrypted vault under
 * `@auth/`, so these commands work with the server stopped.
 *
 * - `server status`: configured address, whether it answers, auth counts.
 * - `server user set|list|remove`: web users. Passwords never come from an
 *   argument: they are typed without echo or read from stdin.
 * - `server token create|list|revoke`: API tokens. The value is printed
 *   once, by `create`.
 * - `server oauth list|revoke`: OAuth clients (ChatGPT, claude.ai...).
 * - `server reset-auth`: removes every user, token and OAuth grant.
 */
import { manifest } from "../../app/manifest.ts";
import { ExitCode } from "../../app/exit-codes.ts";
import { error } from "../../app/errors.ts";
import {
  createApiToken,
  createUser,
  generatePassword,
  isValidUsername,
  listApiTokens,
  listOAuthClients,
  listUsers,
  normalizeScopes,
  PASSWORD_MIN,
  removeUser,
  resetAuth,
  revokeApiToken,
  revokeOAuthClient,
  rotateApiToken,
  SCOPES,
  setPassword,
  type Scope,
} from "../../auth/index.ts";
import { confirm, readSecret } from "../input.ts";
import { blocks, color, table } from "../format.ts";
import type { Command } from "../registry.ts";

const codes = [ExitCode.CREDENTIALS, ExitCode.AUTH, ExitCode.NOT_FOUND] as const;

function when(iso: string | null): string {
  return iso ? iso.replace("T", " ").slice(0, 16) : "never";
}

const status: Command = {
  name: "status",
  description: "Show the configured address, whether the server answers and the authentication counts.",
  exitCodes: [ExitCode.SERVER],
  examples: [`${manifest.bin} server status`, `${manifest.bin} server status --json`],
  run: async () => {
    const { serverStatus } = await import("../../server/status.ts");
    const s = await serverStatus();
    return {
      data: s,
      text: () =>
        blocks(
          `${s.running ? color.ok("● running") : color.dim("○ stopped")}  ${s.publicUrl}${s.runningVersion ? color.dim(`  v${s.runningVersion}`) : ""}`,
          table([
            ["listen", `${s.host}:${s.port}`],
            ["MCP", s.mcpUrl],
            ["users", s.auth.needsSetup ? color.warn("none (setup pending)") : String(s.auth.users)],
            ["API tokens", String(s.auth.apiTokens)],
            ["OAuth clients", `${s.auth.oauthClients} (${s.auth.connectedClients} connected)`],
          ]),
          s.running ? undefined : color.dim(`Start it with "${manifest.bin} serve".`),
        ),
    };
  },
};

const connect: Command = {
  name: "connect",
  description: "Check whether ChatGPT and claude.ai can reach the server over its public URL.",
  exitCodes: [ExitCode.SERVER],
  examples: [`${manifest.bin} server connect`, `${manifest.bin} server connect --json`],
  run: async () => {
    const { checkServerConnect } = await import("../../server/connect.ts");
    const report = await checkServerConnect();
    const marks = {
      ok: color.ok("✓"),
      warn: color.warn("!"),
      fail: color.error("✗"),
      skipped: color.dim("-"),
    } as const;
    return {
      data: report,
      code: report.ok ? ExitCode.SUCCESS : ExitCode.SERVER,
      text: () => {
        const lines = report.checks.map((c) =>
          c.fix ? `${marks[c.status]} ${c.name}: ${c.detail}\n  ${color.dim(c.fix)}` : `${marks[c.status]} ${c.name}: ${c.detail}`,
        );
        const steps = report.steps.map((s, i) => `${i + 1}. ${s}`).join("\n");
        return blocks(
          lines.join("\n"),
          report.mcpUrl ? `MCP URL: ${report.mcpUrl}` : undefined,
          steps,
        );
      },
    };
  },
};

async function readPassword(stdin: boolean): Promise<string> {
  const first = await readSecret("Password");
  if (!stdin && process.stdin.isTTY) {
    const again = await readSecret("Repeat the password");
    if (again !== first) throw error.usage("The passwords do not match.");
  }
  if (first.length < PASSWORD_MIN) throw error.usage(`Use at least ${PASSWORD_MIN} characters.`);
  return first;
}

const userSet: Command = {
  name: "set",
  description: "Create a web user or change its password. The password is typed without echo, read from stdin or generated.",
  arguments: [{ name: "username", description: "Lower-case login: letters, digits, dot, hyphen and underscore (2 to 32).", required: true }],
  options: [
    { name: "--stdin", description: "Read the password from the first stdin line." },
    { name: "--generate", description: "Generate a strong 24-character password and print it once." },
  ],
  exitCodes: codes,
  interactive: true,
  examples: [
    `${manifest.bin} server user set admin`,
    `${manifest.bin} server user set admin --generate`,
    `printf '%s' "$PASSWORD" | ${manifest.bin} server user set admin --stdin`,
  ],
  run: async (ctx) => {
    const username = String(ctx.args[0]).trim().toLowerCase();
    if (!isValidUsername(username)) throw error.usage("Invalid username: use 2 to 32 lower-case letters, digits, dot, hyphen or underscore.");
    const generate = ctx.options.generate === true;
    const stdin = ctx.options.stdin === true;
    if (generate && stdin) throw error.usage("Use either --generate or --stdin, not both.");
    const password = generate ? generatePassword() : await readPassword(stdin);
    const exists = listUsers().some((u) => u.username === username);
    if (exists) setPassword(username, password);
    else createUser(username, password);
    if (generate) {
      return {
        data: { username, created: !exists, password },
        text: () =>
          blocks(
            `${color.ok("✓")} ${exists ? "password changed for" : "user created:"} ${username}`,
            password,
            color.warn("This is the only time the password is shown."),
          ),
      };
    }
    return {
      data: { username, created: !exists },
      text: () => `${color.ok("✓")} ${exists ? "password changed for" : "user created:"} ${username}`,
    };
  },
};

const userList: Command = {
  name: "list",
  description: "List web users with creation and last login dates.",
  exitCodes: codes,
  examples: [`${manifest.bin} server user list`],
  run: () => {
    const users = listUsers();
    return {
      data: { users },
      text: () => (users.length ? table(users.map((u) => [u.username, `created ${when(u.createdAt)} · last login ${when(u.lastLoginAt)}`])) : color.dim("no users yet")),
    };
  },
};

const userRemove: Command = {
  name: "remove",
  description: "Remove a web user. Its browser sessions stop working at once.",
  arguments: [{ name: "username", description: "Login to remove.", required: true }],
  exitCodes: codes,
  examples: [`${manifest.bin} server user remove alice`],
  run: (ctx) => {
    const username = String(ctx.args[0]).trim().toLowerCase();
    if (!removeUser(username)) throw error.notFound(`User "${username}" does not exist.`);
    return { data: { username, removed: true }, text: () => `${color.ok("✓")} user removed: ${username}` };
  },
};

const user: Command = {
  name: "user",
  description: "Manage the users of the web app.",
  subcommands: [userSet, userList, userRemove],
};

function parseExpiry(raw: unknown): string | null {
  if (raw === undefined || raw === false) return null;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 3650) throw error.usage("--expires takes a number of days from 1 to 3650.");
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

const tokenCreate: Command = {
  name: "create",
  description: "Create an API token. The value is shown once; store it in the client that uses it.",
  arguments: [{ name: "name", description: "Label that identifies where the token is used (e.g. n8n, ci).", required: true }],
  options: [
    { name: "--scope", description: "Comma-separated scopes: read, write, admin (default read,write).", argument: { name: "scopes" }, default: "read,write" },
    { name: "--expires", description: "Days until the token expires. Without it the token does not expire.", argument: { name: "days" } },
  ],
  exitCodes: codes,
  examples: [`${manifest.bin} server token create n8n`, `${manifest.bin} server token create ci --scope read --expires 90`],
  run: (ctx) => {
    const raw = String(ctx.options.scope ?? "read,write").split(",").map((s) => s.trim()).filter(Boolean);
    const invalid = raw.filter((s) => !(SCOPES as readonly string[]).includes(s));
    if (invalid.length) throw error.usage(`Unknown scope: ${invalid.join(", ")}. Use ${SCOPES.join(", ")}.`);
    const created = createApiToken(String(ctx.args[0]), normalizeScopes(raw as Scope[]), parseExpiry(ctx.options.expires));
    return {
      data: created,
      text: () =>
        blocks(
          created.token,
          color.dim(`${created.info.name} · ${created.info.scopes.join(", ")} · ${created.info.expiresAt ? `expires ${when(created.info.expiresAt)}` : "no expiry"}`),
          color.warn("This is the only time the token is shown."),
        ),
    };
  },
};

const tokenList: Command = {
  name: "list",
  description: "List API tokens without their values.",
  exitCodes: codes,
  examples: [`${manifest.bin} server token list --json`],
  run: () => {
    const tokens = listApiTokens();
    return {
      data: { tokens },
      text: () =>
        tokens.length
          ? table(tokens.map((t) => [t.id, `${t.name} · ${t.prefix}… · ${t.scopes.join(",")} · last used ${when(t.lastUsedAt)}${t.expiresAt ? ` · expires ${when(t.expiresAt)}` : ""}`]))
          : color.dim("no API tokens"),
    };
  },
};

const tokenRotate: Command = {
  name: "rotate",
  description: "Generate a new value for an API token and invalidate the old one in the same vault write. Keeps name and scopes.",
  arguments: [{ name: "id", description: "Token id shown by `server token list` (tok_...).", required: true }],
  options: [{ name: "--expires", description: "Days until the new token expires. Without it, keeps the original expiry rule.", argument: { name: "days" } }],
  exitCodes: codes,
  examples: [`${manifest.bin} server token rotate tok_0123456789`, `${manifest.bin} server token rotate tok_0123456789 --expires 90`],
  run: (ctx) => {
    const id = String(ctx.args[0]);
    const expiresAt = ctx.options.expires === undefined ? undefined : parseExpiry(ctx.options.expires);
    const rotated = rotateApiToken(id, expiresAt);
    return {
      data: rotated,
      text: () =>
        blocks(
          rotated.token,
          color.dim(
            `${rotated.info.name} · ${rotated.info.id} (replaced ${rotated.replaced}) · ${rotated.info.scopes.join(", ")} · ${rotated.info.expiresAt ? `expires ${when(rotated.info.expiresAt)}` : "no expiry"}`,
          ),
          color.warn("This is the only time the token is shown."),
        ),
    };
  },
};

const tokenRevoke: Command = {
  name: "revoke",
  description: "Revoke an API token by id.",
  arguments: [{ name: "id", description: "Token id shown by `server token list` (tok_...).", required: true }],
  exitCodes: codes,
  examples: [`${manifest.bin} server token revoke tok_0123456789`],
  run: (ctx) => {
    const id = String(ctx.args[0]);
    if (!revokeApiToken(id)) throw error.notFound(`Token "${id}" does not exist.`);
    return { data: { id, revoked: true }, text: () => `${color.ok("✓")} token revoked: ${id}` };
  },
};

const token: Command = {
  name: "token",
  description: "Manage API tokens for /api/v1 and /mcp.",
  subcommands: [tokenCreate, tokenList, tokenRotate, tokenRevoke],
};

const oauthList: Command = {
  name: "list",
  description: "List OAuth clients (ChatGPT, claude.ai and others) and whether they are connected.",
  exitCodes: codes,
  examples: [`${manifest.bin} server oauth list`],
  run: () => {
    const clients = listOAuthClients();
    return {
      data: { clients },
      text: () =>
        clients.length
          ? table(clients.map((c) => [c.name, `${c.connected ? color.ok("connected") : color.dim("not connected")} · ${c.scopes.join(",") || "-"} · last used ${when(c.lastUsedAt)} · ${c.clientId}`]))
          : color.dim("no OAuth clients"),
    };
  },
};

const oauthRevoke: Command = {
  name: "revoke",
  description: "Disconnect an OAuth client and revoke its tokens.",
  arguments: [{ name: "client-id", description: "Client id shown by `server oauth list`.", required: true }],
  exitCodes: codes,
  examples: [`${manifest.bin} server oauth revoke client_abc123`],
  run: (ctx) => {
    const id = String(ctx.args[0]);
    if (!revokeOAuthClient(id)) throw error.notFound(`OAuth client "${id}" does not exist.`);
    return { data: { clientId: id, revoked: true }, text: () => `${color.ok("✓")} OAuth client revoked: ${id}` };
  },
};

const oauth: Command = {
  name: "oauth",
  description: "Manage OAuth clients connected to /mcp.",
  subcommands: [oauthList, oauthRevoke],
};

const resetAuthCommand: Command = {
  name: "reset-auth",
  description: "Remove every user, API token and OAuth connection. Credentials are kept.",
  options: [{ name: "--yes", aliases: ["-y"], description: "Skip the confirmation." }],
  exitCodes: [...codes, ExitCode.INTERRUPTED],
  interactive: true,
  examples: [`${manifest.bin} server reset-auth --yes`],
  run: async (ctx) => {
    if (ctx.options.yes !== true) {
      const ok = await confirm("Remove every user, API token and OAuth connection?", false);
      if (!ok) throw error.interrupted("Operation cancelled.");
    }
    resetAuth();
    return { data: { reset: true }, text: () => `${color.ok("✓")} authentication reset; the next "${manifest.bin} serve" prints a new setup code` };
  },
};

/** Subcommands of `server`. */
export const serverAuthSubcommands: Command[] = [status, connect, user, token, oauth, resetAuthCommand];

export const serverCommand: Command = {
  name: "server",
  description: "Status, connectivity, users, API tokens and OAuth clients of the web mode.",
  subcommands: serverAuthSubcommands,
  examples: [`${manifest.bin} server status`, `${manifest.bin} server connect`, `${manifest.bin} server user set admin --generate`, `${manifest.bin} server token create n8n --scope read`],
};

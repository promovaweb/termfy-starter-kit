/**
 * Reading and writing settings.toml.
 *
 * The file keeps preferences in plain text, in TOML. A legacy
 * `settings.json` is migrated on the first read: its values are kept, the
 * TOML file is written and the JSON file is renamed to `settings.json.bak`.
 * Nested keys use dot notation
 * (`output.format`). The schema below lists the keys the skeleton knows;
 * derived projects extend `SETTINGS_SCHEMA` and get validation, defaults and
 * automatic documentation in the `config` command help.
 */
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { paths, exists, ensureBaseDir } from "./paths.ts";
import { parseToml, stringifyToml } from "./toml.ts";
import { manifest } from "../app/manifest.ts";
import { classifyFsError, error } from "../app/errors.ts";
import { ExitCode } from "../app/exit-codes.ts";

/** Type accepted by a settings key. */
export type SettingType = "string" | "number" | "boolean" | "enum";

/** Description of a known key. */
export interface SettingDefinition {
  key: string;
  type: SettingType;
  default: string | number | boolean;
  description: string;
  /** Accepted values when `type` is `enum`. */
  values?: readonly string[];
}

/**
 * Default port of the web server: a stable hash of the binary name mapped to
 * 40000-49999, so two Termfy binaries on the same machine do not collide.
 */
export function defaultServerPort(bin: string = manifest.bin): number {
  let hash = 2166136261;
  for (const char of bin) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return 40000 + (hash % 10000);
}

/** Schema of the keys the skeleton recognizes. */
export const SETTINGS_SCHEMA: readonly SettingDefinition[] = Object.freeze([
  {
    key: "output.format",
    type: "enum",
    default: "text",
    values: ["text", "json"],
    description: "Default CLI output format when --json is not given.",
  },
  {
    key: "output.colors",
    type: "boolean",
    default: true,
    description: "Use ANSI colors in text output. NO_COLOR=1 always disables them.",
  },
  {
    key: "tui.initialTab",
    type: "enum",
    default: "overview",
    values: ["overview", "settings", "credentials", "docs", "about", "server", "access"],
    description: "Tab opened when the TUI starts.",
  },
  {
    key: "tui.theme",
    type: "enum",
    default: "terminal",
    values: ["terminal"],
    description: "TUI colors always inherit the terminal palette.",
  },
  {
    key: "tui.icons",
    type: "enum",
    default: "auto",
    values: ["auto", "nerd", "unicode", "ascii"],
    description: "TUI icon set. `auto` (default) uses Nerd Font glyphs on Ghostty, Kitty, WezTerm and Omarchy, plain characters on the Linux console and Unicode symbols elsewhere.",
  },
  {
    key: "tui.motion",
    type: "boolean",
    default: true,
    description: "Short TUI animations (dialogs and toasts sliding in). Turn off for a static interface.",
  },
  {
    key: "tui.mouse",
    type: "boolean",
    default: true,
    description: "Mouse support in the TUI: click tabs, key bar items, help rows and list rows; wheel scrolls. Turn off to let the terminal select text.",
  },
  {
    key: "server.host",
    type: "string",
    default: "127.0.0.1",
    description: "Address the web server listens on. Use 0.0.0.0 to reach it from the network or the tailnet.",
  },
  {
    key: "server.port",
    type: "number",
    default: defaultServerPort(),
    description: "Port of the web server. The default is derived from the binary name (40000-49999).",
  },
  {
    key: "server.public_url",
    type: "string",
    default: "",
    description: "Public base URL (https) used in OAuth metadata and connection instructions. Empty means http://<host>:<port>.",
  },
  {
    key: "server.allowed_origins",
    type: "string",
    default: "",
    description: "Comma-separated extra origins allowed by CORS on /mcp and /.well-known. The public URL is always allowed.",
  },
  {
    key: "server.trust_proxy",
    type: "boolean",
    default: false,
    description: "Use the caller IP sent in X-Forwarded-For by a local reverse proxy or tunnel in the attempt limits.",
  },
  {
    key: "telemetry.enabled",
    type: "boolean",
    default: false,
    description: "Reserved for derived projects. The skeleton sends nothing.",
  },
]);

export type Settings = Record<string, unknown>;

/** Returns an object with every default value, already nested. */
export function defaultSettings(): Settings {
  const result: Settings = {};
  for (const def of SETTINGS_SCHEMA) setPath(result, def.key, def.default);
  return result;
}

/** Parses and validates the content of a settings file. */
function parseSettingsText(raw: string, path: string, format: "toml" | "json"): Settings {
  let data: unknown;
  try {
    data = format === "toml" ? parseToml(raw) : JSON.parse(raw);
  } catch {
    throw error.config(`${path} does not contain valid ${format.toUpperCase()}.`, { path });
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw error.config(`${path} must contain a ${format === "toml" ? "TOML document" : "JSON object"}.`, { path });
  }
  return data as Settings;
}

function readText(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (e) {
    throw classifyFsError(e, ExitCode.CONFIG, `Failed to read ${path}`);
  }
}

/**
 * Migrates a legacy settings.json to settings.toml, keeping every value.
 * Returns the migrated preferences, or null when there is nothing to migrate.
 */
export function migrateLegacySettings(): Settings | null {
  const legacy = paths.legacySettings();
  if (exists(paths.settings()) || !exists(legacy)) return null;
  const data = parseSettingsText(readText(legacy), legacy, "json");
  writeSettings(merge(defaultSettings(), data));
  try {
    renameSync(legacy, `${legacy}.bak`);
  } catch (e) {
    throw classifyFsError(e, ExitCode.CONFIG, `Failed to rename ${legacy}`);
  }
  return data;
}

/** Reads settings.toml (migrating a legacy settings.json). A missing file yields the defaults. */
export function readSettings(): Settings {
  migrateLegacySettings();
  const path = paths.settings();
  if (!exists(path)) return defaultSettings();
  const settings = merge(defaultSettings(), parseSettingsText(readText(path), path, "toml"));
  setPath(settings, "tui.theme", "terminal");
  return settings;
}

/** Writes settings.toml atomically (temporary file and rename, mode 0600). */
export function writeSettings(settings: Settings): string {
  ensureBaseDir();
  const path = paths.settings();
  let text: string;
  try {
    text = stringifyToml(settings);
  } catch (e) {
    throw error.config(e instanceof Error ? e.message : String(e), { path });
  }
  const temporary = `${path}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, text, { mode: 0o600 });
    renameSync(temporary, path);
  } catch (e) {
    throw classifyFsError(e, ExitCode.CONFIG, `Failed to write ${path}`);
  }
  return path;
}

/** Reads a value by dot path. Returns `undefined` when absent. */
export function getPath(object: Settings, key: string): unknown {
  return key.split(".").reduce<unknown>((current, part) => {
    if (current && typeof current === "object") return (current as Record<string, unknown>)[part];
    return undefined;
  }, object);
}

/** Sets a value by dot path, creating intermediate levels. */
export function setPath(object: Settings, key: string, value: unknown): void {
  const parts = key.split(".");
  let current: Record<string, unknown> = object;
  for (const part of parts.slice(0, -1)) {
    if (!current[part] || typeof current[part] !== "object") current[part] = {};
    current = current[part] as Record<string, unknown>;
  }
  current[parts[parts.length - 1] as string] = value;
}

/** Removes a value by dot path. Returns `true` when something was removed. */
export function removePath(object: Settings, key: string): boolean {
  const parts = key.split(".");
  let current: Record<string, unknown> = object;
  for (const part of parts.slice(0, -1)) {
    const next = current[part];
    if (!next || typeof next !== "object") return false;
    current = next as Record<string, unknown>;
  }
  const last = parts[parts.length - 1] as string;
  if (!(last in current)) return false;
  delete current[last];
  return true;
}

/** Finds the schema definition of a key. */
export function definitionOf(key: string): SettingDefinition | undefined {
  return SETTINGS_SCHEMA.find((def) => def.key === key);
}

/**
 * Validates and normalizes `server.public_url`.
 *
 * Accepts an empty string (meaning the local listen address) or an `http://`
 * or `https://` URL with a host, no credentials, no query string and no
 * fragment. Trailing slashes are removed.
 */
export function normalizePublicUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw error.config(`Invalid public URL "${trimmed}". Use http:// or https:// with a host.`, { key: "server.public_url", value: raw });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw error.config(`Public URL must use http:// or https://; got "${parsed.protocol}".`, { key: "server.public_url", value: raw });
  }
  if (!parsed.hostname) {
    throw error.config("Public URL must include a host.", { key: "server.public_url", value: raw });
  }
  const authority = trimmed.slice(trimmed.indexOf("://") + 3).split(/[/?#]/, 1)[0] ?? "";
  if (parsed.username || parsed.password || authority.includes("@")) {
    throw error.config("Public URL must not include a username or password.", { key: "server.public_url", value: raw });
  }
  if (parsed.search || trimmed.includes("?")) {
    throw error.config("Public URL must not include a query string.", { key: "server.public_url", value: raw });
  }
  if (parsed.hash || trimmed.includes("#")) {
    throw error.config("Public URL must not include a fragment (#).", { key: "server.public_url", value: raw });
  }
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

/**
 * Converts the text typed in the terminal to the type declared in the
 * schema. Keys outside the schema are accepted as strings, leaving room for
 * derived-project extensions; `--help` marks them as free keys.
 */
export function convertValue(key: string, text: string): unknown {
  const def = definitionOf(key);
  if (!def) return text;
  if (key === "server.public_url") return normalizePublicUrl(text);
  switch (def.type) {
    case "boolean": {
      const lower = text.toLowerCase();
      if (["true", "1", "yes", "on"].includes(lower)) return true;
      if (["false", "0", "no", "off"].includes(lower)) return false;
      throw error.config(`"${key}" expects true or false; got "${text}".`, { key, value: text });
    }
    case "number": {
      const number = Number(text);
      if (!Number.isFinite(number)) {
        throw error.config(`"${key}" expects a number; got "${text}".`, { key, value: text });
      }
      return number;
    }
    case "enum": {
      if (!def.values?.includes(text)) {
        throw error.config(`"${key}" accepts only: ${def.values?.join(", ")}; got "${text}".`, {
          key,
          value: text,
          accepted: def.values,
        });
      }
      return text;
    }
    default:
      return text;
  }
}

/** Flattens a nested object into `dot.key = value` pairs. */
export function flatten(object: Settings, prefix = ""): Array<[string, unknown]> {
  const pairs: Array<[string, unknown]> = [];
  for (const [k, v] of Object.entries(object)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) pairs.push(...flatten(v as Settings, key));
    else pairs.push([key, v]);
  }
  return pairs.sort((a, b) => a[0].localeCompare(b[0]));
}

function merge(base: Settings, extra: Settings): Settings {
  const out: Settings = { ...base };
  for (const [k, v] of Object.entries(extra)) {
    const current = out[k];
    if (v && typeof v === "object" && !Array.isArray(v) && current && typeof current === "object") {
      out[k] = merge(current as Settings, v as Settings);
    } else {
      out[k] = v;
    }
  }
  return out;
}

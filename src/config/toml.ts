/**
 * Minimal TOML writer for the preferences file.
 *
 * Reading uses Bun's native parser (`Bun.TOML.parse`). Writing is done here
 * because Bun has no TOML serializer: top-level scalars come first, then one
 * `[table]` per nested object (`[server]`, `[tui]`, `[a.b]`). Supported
 * values are strings, finite numbers, booleans and arrays of those, which
 * covers every type of the settings schema.
 */

const BARE_KEY = /^[A-Za-z0-9_-]+$/;

function key(name: string): string {
  return BARE_KEY.test(name) ? name : JSON.stringify(name);
}

function scalar(value: unknown, path: string): string {
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`TOML cannot represent the number at "${path}".`);
    return String(value);
  }
  if (Array.isArray(value)) return `[${value.map((item, i) => scalar(item, `${path}[${i}]`)).join(", ")}]`;
  throw new Error(`TOML writer does not support the value at "${path}".`);
}

function isTable(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function writeTable(object: Record<string, unknown>, prefix: string[], out: string[]): void {
  const entries = Object.entries(object).filter(([, v]) => v !== undefined && v !== null);
  const scalars = entries.filter(([, v]) => !isTable(v));
  const tables = entries.filter(([, v]) => isTable(v));
  if (prefix.length > 0 && (scalars.length > 0 || tables.length === 0)) {
    if (out.length > 0) out.push("");
    out.push(`[${prefix.map(key).join(".")}]`);
  }
  for (const [name, value] of scalars) out.push(`${key(name)} = ${scalar(value, [...prefix, name].join("."))}`);
  for (const [name, value] of tables) writeTable(value as Record<string, unknown>, [...prefix, name], out);
}

/** Serializes a nested object as TOML text ending with a newline. */
export function stringifyToml(object: Record<string, unknown>): string {
  const out: string[] = [];
  writeTable(object, [], out);
  return `${out.join("\n")}\n`;
}

/** Parses TOML text with Bun's native parser. */
export function parseToml(text: string): unknown {
  return Bun.TOML.parse(text);
}

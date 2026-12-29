/**
 * Credentials vault in credentials.json.
 *
 * The file holds an `EncryptedEnvelope` whose decrypted content is a
 * `{ name: value }` object. Names match `[a-z0-9_.-]`, lower case, and
 * identify the API or service (`openai.api_key`, `github.token`).
 *
 * Entries whose name starts with `@` are reserved for the binary itself:
 * the web mode keeps its authentication under `@auth/` (users, API
 * tokens, OAuth clients and grants, signing keys). User-facing functions
 * (`listCredentials`, `getCredential`, `setCredential`,
 * `removeCredential`, `vaultStatus`) never see them, and `clearVault`
 * keeps them. Only `src/auth/` reads and writes them, through
 * `updateVault`.
 *
 * Writes are atomic (temporary file and rename, mode 0600) and serialized
 * across processes by a lock file, because `serve` and a CLI command may
 * write the vault at the same time.
 *
 * None of these functions writes a value to logs or error messages. The
 * `credentials get` command masks by default and only reveals with
 * `--reveal`. The MCP server exposes names and metadata only.
 */
import { readFileSync, writeFileSync, unlinkSync, mkdtempSync, renameSync, rmSync, chmodSync, openSync, closeSync, statSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { paths, exists, ensureBaseDir, MASTER_KEY_VARIABLE } from "./paths.ts";
import { encrypt, decrypt, isEnvelope, getMasterKey, masterKeySource, keyFromEnv, type MasterKeySource } from "./crypto.ts";
import { classifyFsError, error } from "../app/errors.ts";
import { ExitCode } from "../app/exit-codes.ts";
import { manifest } from "../app/manifest.ts";

export type Vault = Record<string, string>;

const NAME_PATTERN = /^[a-z0-9][a-z0-9_.-]{0,63}$/;

/** Prefix of the reserved entries; never shown as user credentials. */
export const RESERVED_PREFIX = "@";

/** Tells whether a vault entry is reserved for the binary itself. */
export function isReserved(name: string): boolean {
  return name.startsWith(RESERVED_PREFIX);
}

const LOCK_TIMEOUT_MS = 5000;
const LOCK_STALE_MS = 15000;
const sleeper = new Int32Array(new SharedArrayBuffer(4));

/**
 * Runs `fn` holding the vault lock (`credentials.json.lock`, created
 * exclusively). Waits up to 5 s for another process; a lock older than 15 s
 * is considered abandoned and removed.
 */
export function withVaultLock<T>(fn: () => T): T {
  ensureBaseDir();
  const lock = `${paths.credentials()}.lock`;
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let fd: number | undefined;
  while (fd === undefined) {
    try {
      fd = openSync(lock, "wx", 0o600);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw classifyFsError(e, ExitCode.CREDENTIALS, `Failed to lock ${lock}`);
      try {
        if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) unlinkSync(lock);
      } catch {
        // The other process released the lock in the meantime.
      }
      if (Date.now() > deadline) throw error.credentials(`The vault is locked by another process (${lock}).`);
      Atomics.wait(sleeper, 0, 0, 10);
    }
  }
  try {
    return fn();
  } finally {
    closeSync(fd);
    try {
      unlinkSync(lock);
    } catch {
      // Already removed as stale by another process.
    }
  }
}

/**
 * Reads, changes and writes the vault under the lock. The mutator receives
 * the whole vault, reserved entries included, and returns `false` to skip
 * the write. Used by `src/auth/` for the `@auth/` entries.
 */
export function updateVault(mutator: (vault: Vault) => boolean | void): void {
  withVaultLock(() => {
    const vault = exists(paths.credentials()) ? readVault() : {};
    if (mutator(vault) === false) return;
    writeVault(vault);
  });
}

/** Validates a credential name and returns it normalized. */
export function validateName(name: string): string {
  const clean = name.trim().toLowerCase();
  if (!NAME_PATTERN.test(clean)) {
    throw error.usage(
      `Invalid credential name: "${name}". Use lower-case letters, digits, dot, hyphen or underscore (up to 64 characters).`,
      { name },
    );
  }
  return clean;
}

/** Reads and decrypts the vault. A missing file yields an empty vault. */
export function readVault(keyOverride?: Buffer): Vault {
  const path = paths.credentials();
  if (!exists(path)) return {};
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (e) {
    throw classifyFsError(e, ExitCode.CREDENTIALS, `Failed to read ${path}`);
  }
  let envelope: unknown;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw error.credentials(`${path} does not contain valid JSON.`, { path });
  }
  if (!isEnvelope(envelope)) {
    throw error.credentials(`${path} is not in the expected encrypted format.`, { path });
  }
  const key = keyOverride ?? getMasterKey(false);
  const text = decrypt(envelope, key);
  let vault: unknown;
  try {
    vault = JSON.parse(text);
  } catch {
    throw error.credentials("The decrypted content of credentials.json is not valid JSON.");
  }
  if (!vault || typeof vault !== "object" || Array.isArray(vault)) {
    throw error.credentials("The decrypted content of credentials.json must be an object.");
  }
  return vault as Vault;
}

/**
 * Encrypts and writes the whole vault atomically, creating the master key if
 * needed. Callers that read and then write must hold `withVaultLock`.
 */
export function writeVault(vault: Vault): string {
  ensureBaseDir();
  const key = getMasterKey(true);
  const envelope = encrypt(JSON.stringify(vault), key);
  const path = paths.credentials();
  const temporary = `${path}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify(envelope, null, 2)}\n`, { mode: 0o600 });
    renameSync(temporary, path);
  } catch (e) {
    throw classifyFsError(e, ExitCode.CREDENTIALS, `Failed to write ${path}`);
  }
  return path;
}

/** Sets or replaces a credential. */
export function setCredential(name: string, value: string): void {
  const key = validateName(name);
  if (value.length === 0) throw error.usage("The credential value cannot be empty.", { name: key });
  updateVault((vault) => {
    vault[key] = value;
  });
}

/**
 * Reads a credential. Absence throws CREDENTIALS so that the caller (a
 * command that calls an API) exits with the right code.
 */
export function getCredential(name: string): string {
  const key = validateName(name);
  const vault = readVault();
  const value = vault[key];
  if (value === undefined) {
    throw error.credentials(`Credential "${key}" not found. Save it with: ${manifest.bin} credentials set ${key}`, { name: key });
  }
  return value;
}

/** Removes a credential. Returns `false` when it did not exist. */
export function removeCredential(name: string): boolean {
  const key = validateName(name);
  let removed = false;
  updateVault((vault) => {
    if (!(key in vault)) return false;
    delete vault[key];
    removed = true;
  });
  return removed;
}

/** Lists saved names in alphabetical order. */
export function listCredentials(): string[] {
  return Object.keys(readVault()).filter((name) => !isReserved(name)).sort();
}

/**
 * Removes every user credential. Reserved entries (the web mode
 * authentication) are kept; without any, credentials.json is deleted.
 * Keeps master.key. `server reset-auth` is what removes `@auth/`.
 */
export function clearVault(): boolean {
  const path = paths.credentials();
  if (!exists(path)) return false;
  return withVaultLock(() => {
    if (!exists(path)) return false;
    let reserved: Vault = {};
    try {
      reserved = Object.fromEntries(Object.entries(readVault()).filter(([name]) => isReserved(name)));
    } catch {
      // An unreadable vault cannot keep anything: it is removed as before.
    }
    if (Object.keys(reserved).length > 0) {
      writeVault(reserved);
      return true;
    }
    try {
      unlinkSync(path);
    } catch (e) {
      throw classifyFsError(e, ExitCode.CREDENTIALS, `Failed to remove ${path}`);
    }
    return true;
  });
}

/** Masks a secret for display: keeps the first 4 and last 2 characters. */
export function mask(value: string): string {
  if (value.length <= 8) return "*".repeat(value.length);
  return `${value.slice(0, 4)}${"*".repeat(Math.min(value.length - 6, 12))}${value.slice(-2)}`;
}

/** Vault summary without values, for `credentials status` and MCP. */
export function vaultStatus(): {
  file: string;
  exists: boolean;
  masterKeySource: MasterKeySource;
  count: number;
  names: string[];
} {
  const file = paths.credentials();
  const present = exists(file);
  const source = masterKeySource();
  let names: string[] = [];
  if (present && source !== "none") {
    try {
      names = listCredentials();
    } catch {
      names = [];
    }
  }
  return { file, exists: present, masterKeySource: source, count: names.length, names };
}

/**
 * Re-encrypts the vault and replaces the disk key with mode 0600.
 * With fromEnv, the disk key opens the vault and the environment supplies
 * the replacement. Both files are staged before replacement; an ordinary
 * write failure restores the previous key. Runs under the vault lock.
 */
export function rotateMasterKey(fromEnv = false): { rotated: true; source: "env" | "file" } {
  if (!exists(paths.credentials())) throw error.credentials("No credentials vault found.");
  return withVaultLock(() => rotateLocked(fromEnv));
}

/** Rotation steps; the caller holds the vault lock. */
function rotateLocked(fromEnv: boolean): { rotated: true; source: "env" | "file" } {
  if (!exists(paths.credentials())) throw error.credentials("No credentials vault found.");
  const current = getMasterKey(false, fromEnv);
  const vault = readVault(current);
  const fresh = fromEnv ? keyFromEnv() : randomBytes(32);
  if (!fresh) throw error.credentials(`${MASTER_KEY_VARIABLE} must supply the new master key.`);
  const envelope = encrypt(JSON.stringify(vault), fresh);
  const keyPath = paths.masterKey();
  const previous = exists(keyPath) ? readFileSync(keyPath) : undefined;
  let staging: string | undefined;
  let replaced = false;
  let retainBackup = false;
  try {
    staging = mkdtempSync(join(paths.base(), ".rotate-"));
    chmodSync(staging, 0o700);
    if (previous) writeFileSync(join(staging, "previous.key"), previous, { mode: 0o600 });
    const stagedKey = join(staging, "master.key");
    const stagedVault = join(staging, "credentials.json");
    writeFileSync(stagedKey, `${fresh.toString("hex")}\n`, { mode: 0o600 });
    writeFileSync(stagedVault, `${JSON.stringify(envelope, null, 2)}\n`, { mode: 0o600 });
    renameSync(stagedKey, keyPath);
    replaced = true;
    renameSync(stagedVault, paths.credentials());
  } catch {
    if (replaced) {
      try {
        if (previous) renameSync(join(staging!, "previous.key"), keyPath);
        else unlinkSync(keyPath);
      } catch {
        retainBackup = true;
        throw error.credentials(`Key rollback failed. Recovery files remain in ${staging}. ${previous ? "Restore previous.key as master.key" : "Remove the replacement master.key and keep the original environment key"} before using the vault.`);
      }
    }
    throw error.credentials("Could not rotate the master key; the vault was not changed.");
  } finally {
    if (staging && !retainBackup) rmSync(staging, { recursive: true, force: true });
  }
  if (!fromEnv) delete process.env[MASTER_KEY_VARIABLE];
  return { rotated: true, source: fromEnv ? "env" : "file" };
}

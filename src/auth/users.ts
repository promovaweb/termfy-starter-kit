/**
 * Web users, sessions and the first-run setup code (spec 1.0.0-web-mode).
 *
 * Passwords are hashed with argon2id (`Bun.password`). A session is a
 * signed cookie value `<payload>.<hmac>` whose payload carries the
 * username, the expiry and a fingerprint of the password hash, so changing
 * a password ends every open session of that user. While no user exists,
 * `serve` prints a one-time setup code and only the setup flow works.
 */
import { randomBytes, randomInt } from "node:crypto";
import { error } from "../app/errors.ts";
import type { UserInfo } from "./contract.ts";
import { hmac, safeEqual, sha256 } from "./crypto.ts";
import { loadAuth, mutateAuth, nowIso, sessionKey, type StoredUser } from "./store.ts";

/** Session lifetime: 12 hours. */
export const SESSION_SECONDS = 12 * 3600;

/** Minimum password length. */
export const PASSWORD_MIN = 10;

/** Default length of a generated password. */
export const GENERATED_PASSWORD_LENGTH = 24;

/** Unambiguous characters (no 0/O/o, 1/I/i/l) for generated passwords. */
const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

const USERNAME = /^[a-z0-9][a-z0-9._-]{1,31}$/;

/** Generates an unbiased random password without ambiguous characters. */
export function generatePassword(length = GENERATED_PASSWORD_LENGTH): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += PASSWORD_ALPHABET[randomInt(0, PASSWORD_ALPHABET.length)];
  }
  return out;
}

/** True for a valid username (2 to 32 lower-case letters, digits, dot, hyphen, underscore). */
export function isValidUsername(username: string): boolean {
  return USERNAME.test(username);
}

function checkPassword(password: string): void {
  if (password.length < PASSWORD_MIN) throw error.usage(`The password needs at least ${PASSWORD_MIN} characters.`);
  if (password.length > 256) throw error.usage("The password can have at most 256 characters.");
}

function info(user: StoredUser): UserInfo {
  return { username: user.username, createdAt: user.createdAt, lastLoginAt: user.lastLoginAt };
}

/** Lists web users without password hashes. */
export function listUsers(): UserInfo[] {
  return loadAuth().users.map(info);
}

/** Validates a new account, so the setup form can refuse it before spending the one-time code. */
export function checkNewUser(username: string, password: string): void {
  if (!isValidUsername(username.trim().toLowerCase())) throw error.usage("Use 2 to 32 lower-case letters, digits, dot, hyphen or underscore for the username.");
  checkPassword(password);
}

/** Creates a web user; fails when the username is taken or, with `onlyFirst`, when any user exists. */
export function createUser(username: string, password: string, options: { onlyFirst?: boolean } = {}): UserInfo {
  const name = username.trim().toLowerCase();
  checkNewUser(name, password);
  const passwordHash = Bun.password.hashSync(password, { algorithm: "argon2id" });
  return mutateAuth((state) => {
    if (options.onlyFirst && state.users.length) throw error.usage("The server already has a user. Log in instead.");
    if (state.users.some((u) => u.username === name)) throw error.usage(`User "${name}" already exists. Change the password with: server user set ${name}`);
    const user: StoredUser = { username: name, passwordHash, createdAt: nowIso(), lastLoginAt: null };
    state.users.push(user);
    return info(user);
  });
}

/** Changes the password of an existing user, ending its sessions. */
export function setPassword(username: string, password: string): void {
  const name = username.trim().toLowerCase();
  checkPassword(password);
  const passwordHash = Bun.password.hashSync(password, { algorithm: "argon2id" });
  mutateAuth((state) => {
    const user = state.users.find((u) => u.username === name);
    if (!user) throw error.notFound(`User "${name}" does not exist.`);
    user.passwordHash = passwordHash;
  });
}

/** Removes a user. Returns false when it did not exist. */
export function removeUser(username: string): boolean {
  const name = username.trim().toLowerCase();
  return mutateAuth((state) => {
    const before = state.users.length;
    state.users = state.users.filter((u) => u.username !== name);
    if (state.users.length === before) return false;
    // Connections approved by this user end with the account.
    state.grants = state.grants.filter((g) => g.username !== name);
    return true;
  });
}

/** Checks a username and password; records the login time on success. */
export async function verifyLogin(username: string, password: string): Promise<boolean> {
  const name = username.trim().toLowerCase();
  const user = loadAuth().users.find((u) => u.username === name);
  if (!user) {
    // Spend comparable time so the answer does not reveal which usernames exist.
    await Bun.password.verify(password, DUMMY_HASH).catch(() => false);
    return false;
  }
  const ok = await Bun.password.verify(password, user.passwordHash).catch(() => false);
  if (ok) {
    mutateAuth((state) => {
      const stored = state.users.find((u) => u.username === name);
      if (stored) stored.lastLoginAt = nowIso();
    });
  }
  return ok;
}

const DUMMY_HASH = Bun.password.hashSync(randomBytes(16).toString("hex"), { algorithm: "argon2id" });

function fingerprint(user: StoredUser): string {
  return sha256(user.passwordHash).slice(0, 16);
}

/** Creates the signed cookie value of a session for `username`. */
export function createSession(username: string): string {
  const user = loadAuth().users.find((u) => u.username === username);
  if (!user) throw error.notFound(`User "${username}" does not exist.`);
  const payload = Buffer.from(JSON.stringify({ u: user.username, e: Math.floor(Date.now() / 1000) + SESSION_SECONDS, p: fingerprint(user) })).toString("base64url");
  return `${payload}.${hmac(sessionKey(), payload)}`;
}

/** Returns the username of a valid session cookie value, or null. */
export function readSession(cookie: string): string | null {
  const [payload, signature] = cookie.split(".");
  if (!payload || !signature) return null;
  const key = loadAuth().keys?.session;
  if (!key || !safeEqual(hmac(key, payload), signature)) return null;
  let data: { u?: unknown; e?: unknown; p?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof data.u !== "string" || typeof data.e !== "number" || data.e < Date.now() / 1000) return null;
  const user = loadAuth().users.find((u) => u.username === data.u);
  if (!user || data.p !== fingerprint(user)) return null;
  return user.username;
}

let currentSetupCode: string | null = null;

/** One-time setup code of this process, valid while no user exists. */
export function setupCode(): string {
  if (!currentSetupCode) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    currentSetupCode = Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length]).join("");
  }
  return currentSetupCode;
}

/** Consumes the setup code; true once, for the right code, while no user exists. */
export function consumeSetupCode(code: string): boolean {
  if (!currentSetupCode || loadAuth().users.length > 0) return false;
  const ok = safeEqual(code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""), currentSetupCode);
  if (ok) currentSetupCode = null;
  return ok;
}

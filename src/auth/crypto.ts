/**
 * Cryptographic helpers of the auth layer (spec 1.0.0-web-mode): random
 * secrets, SHA-256 of tokens, HMAC signatures, constant-time comparison and
 * the PKCE S256 transform. Stored secrets are always hashes.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Random string of `length` base62 characters (rejection sampling, no bias). */
export function randomBase62(length: number): string {
  let out = "";
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 248) out += BASE62[byte % 62];
      if (out.length === length) break;
    }
  }
  return out;
}

/** Random opaque value, base64url, from `bytes` random bytes. */
export function randomSecret(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 in hex. */
export function sha256(value: string): string {
  return new Bun.CryptoHasher("sha256").update(value).digest("hex");
}

/** HMAC-SHA256 in base64url. */
export function hmac(key: string, value: string): string {
  return createHmac("sha256", key).update(value).digest("base64url");
}

/** Compares two strings in time that does not depend on where they differ. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

/** PKCE S256: base64url(SHA-256(verifier)) without padding. */
export function s256(verifier: string): string {
  return Buffer.from(new Bun.CryptoHasher("sha256").update(verifier).digest()).toString("base64url");
}

/** RFC 7636 code verifier: 43 to 128 unreserved characters. */
export function isCodeVerifier(value: string): boolean {
  return /^[A-Za-z0-9\-._~]{43,128}$/.test(value);
}

/** S256 code challenge: 43 base64url characters. */
export function isCodeChallenge(value: string): boolean {
  return /^[A-Za-z0-9\-_]{43}$/.test(value);
}

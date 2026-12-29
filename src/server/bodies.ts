/**
 * Request bodies of `/api/v1` (spec 1.0.0-web-mode). The routes validate
 * with these schemas and the OpenAPI document publishes them, so the API
 * console and other clients see the same shape the server accepts.
 */
import { z } from "zod";
import { SCOPES } from "../auth/index.ts";

/** POST /api/v1/session */
export const LoginBody = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(256) });
/** POST /api/v1/setup */
export const SetupBody = z.object({ setupCode: z.string().min(1).max(64), username: z.string().min(1).max(64), password: z.string().min(1).max(256) });
/** PUT /api/v1/config */
export const ConfigBody = z.object({ key: z.string().min(1).max(200).describe("Key in dot notation, e.g. output.format."), value: z.string().max(10_000).describe("Text form, converted by the settings schema.") });
/** PUT /api/v1/credentials */
export const CredentialBody = z.object({ name: z.string().min(1).max(64), value: z.string().min(1).max(10_000) });
/** POST /api/v1/tokens */
export const TokenBody = z.object({ name: z.string().min(1).max(80), scopes: z.array(z.enum(SCOPES as [string, ...string[]])).min(1), expiresAt: z.string().datetime().nullable().describe("ISO date, or null for no expiry.") });

/** JSON Schema of a body, as published in the OpenAPI document. */
export function bodySchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadAuth, mutateAuth } from "../src/auth/store.ts";
import { createUser, removeUser } from "../src/auth/users.ts";
import { HOME_VARIABLE } from "../src/config/paths.ts";

const previousHome = process.env[HOME_VARIABLE];
let dir = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "termfy-remove-user-"));
  process.env[HOME_VARIABLE] = dir;
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env[HOME_VARIABLE];
  else process.env[HOME_VARIABLE] = previousHome;
});

test("removing a user ends the OAuth connections that user approved, and only those", async () => {
  await createUser("alice", "correct-horse-battery");
  await createUser("bob", "correct-horse-battery");
  const now = new Date().toISOString();
  mutateAuth((state) => {
    for (const username of ["alice", "bob"]) {
      state.grants.push({ id: `grant_${username}`, clientId: "client_x", username, scopes: ["read"], resource: "https://tools.example.com/mcp", refreshHash: "", retiredRefreshHashes: [], access: [], createdAt: now, lastUsedAt: now, expiresAt: now });
    }
  });
  expect(removeUser("alice")).toBe(true);
  expect(loadAuth().grants.map((g) => g.username)).toEqual(["bob"]);
  expect(removeUser("alice")).toBe(false);
});

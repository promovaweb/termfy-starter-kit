/**
 * Access tab (spec 1.1.0): users, API tokens and OAuth connections from the TUI.
 *
 * Screen tests drive the actions through a recorded context and check the
 * vault; shell tests mount the real TUI to check the secret dialog frames,
 * Tab order, the four reference sizes and the trimmed Server tab. Every test
 * runs under a temporary TERMFY_HOME.
 */
import { afterAll, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { TextRenderable, type Renderable } from "@opentui/core";
import { HOME_VARIABLE, MASTER_KEY_VARIABLE, paths } from "../src/config/paths.ts";
import { createApiToken, createUser, listApiTokens, listOAuthClients, listUsers, oauthRoutes, removeUser, verifyLogin } from "../src/auth/index.ts";
import { createAccessScreen, PASSWORD_CHOICES, TOKEN_VALIDITY } from "../src/tui/screens/access.ts";
import { serverScreen } from "../src/tui/screens/server.ts";
import { screens } from "../src/tui/screens/index.ts";
import { createScreenContext } from "./tui-context.ts";
import { withTui } from "./tui-fixture.ts";
import type { Screen, ScreenContext } from "../src/tui/screen.ts";

const previousHome = process.env[HOME_VARIABLE];
const previousKey = process.env[MASTER_KEY_VARIABLE];
const directory = mkdtempSync(join(tmpdir(), "termfy-access-"));
beforeEach(() => {
  process.env[HOME_VARIABLE] = directory;
  delete process.env[MASTER_KEY_VARIABLE];
  rmSync(directory, { recursive: true, force: true });
});
afterAll(() => {
  if (previousHome === undefined) delete process.env[HOME_VARIABLE]; else process.env[HOME_VARIABLE] = previousHome;
  if (previousKey === undefined) delete process.env[MASTER_KEY_VARIABLE]; else process.env[MASTER_KEY_VARIABLE] = previousKey;
  rmSync(directory, { recursive: true, force: true });
});

async function action(screen: Screen, key: string, ctx: ScreenContext): Promise<void> {
  await screen.actions?.find((entry) => entry.keys.includes(key))?.run(ctx);
}

/** Bytes of the vault file, to prove a cancelled dialog wrote nothing. */
function vault(): string {
  return existsSync(paths.credentials()) ? readFileSync(paths.credentials(), "utf8") : "";
}

/** Registers an OAuth client through the real DCR endpoint. */
async function registerClient(name: string): Promise<void> {
  const routes = oauthRoutes({ publicUrl: "https://mcp.example.com", sessionUser: async () => null });
  const request = new Request("https://mcp.example.com/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: name, redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }),
  });
  const response = await routes(request, new URL(request.url));
  expect(response?.status).toBe(201);
}

/** Mounts a fresh Access screen in a test renderer with a recorded context. */
async function mounted(width = 120, height = 36) {
  const setup = await createTestRenderer({ width, height });
  const fixture = createScreenContext(setup.renderer, width >= 120 ? "wide" : width >= 80 ? "medium" : "compact");
  const screen = createAccessScreen();
  let node = screen.mount(fixture.ctx);
  setup.renderer.root.add(node);
  fixture.ctx.refresh = () => {
    setup.renderer.root.remove(node);
    node.destroyRecursively();
    node = screen.mount(fixture.ctx);
    setup.renderer.root.add(node);
  };
  return { setup, fixture, screen, frame: async () => { await setup.renderOnce(); return setup.captureCharFrame(); } };
}

test("creates a user with a generated password shown only in the secret dialog", async () => {
  const { setup, fixture, screen, frame } = await mounted();
  try {
    expect(await frame()).toContain("No users yet");
    fixture.answers.prompt = async () => "alice";
    fixture.answers.choose = async (options) => { expect(options.items).toEqual(PASSWORD_CHOICES); return 0; };
    await action(screen, "a", fixture.ctx);
    expect(listUsers().map((u) => u.username)).toEqual(["alice"]);
    expect(fixture.secrets).toHaveLength(1);
    const password = fixture.secrets[0]!.value;
    expect(password).toHaveLength(24);
    expect(await verifyLogin("alice", password)).toBe(true);
    const shown = await frame();
    expect(shown).toContain("alice");
    expect(shown).not.toContain(password);
  } finally { setup.renderer.destroy(); }
});

test("creates a user with a typed password asked twice, secretly, and refuses different passwords", async () => {
  const { setup, fixture, screen } = await mounted();
  try {
    let step = 0;
    fixture.answers.choose = async () => 1;
    fixture.answers.prompt = async (options) => {
      step++;
      if (step === 1) return "bob";
      expect(options.secret).toBe(true);
      if (step === 2) { expect(options.validate?.("short")).toBeDefined(); return "first-password-123"; }
      expect(options.validate?.("other-password-456")).toBe("The passwords do not match.");
      return "other-password-456";
    };
    const before = vault();
    await action(screen, "a", fixture.ctx);
    expect(listUsers()).toHaveLength(0);
    expect(vault()).toBe(before);
    expect(fixture.notifications.at(-1)?.[1]).toBe("error");

    step = 0;
    fixture.answers.prompt = async () => (++step === 1 ? "bob" : "typed-password-123");
    await action(screen, "a", fixture.ctx);
    expect(await verifyLogin("bob", "typed-password-123")).toBe(true);
    expect(fixture.secrets).toHaveLength(0);
  } finally { setup.renderer.destroy(); }
});

test("changes the password of the selected user, generated and typed", async () => {
  createUser("alice", "initial-password-1");
  const { setup, fixture, screen } = await mounted();
  try {
    fixture.answers.choose = async () => 0;
    await action(screen, "p", fixture.ctx);
    const generated = fixture.secrets.at(-1)!.value;
    expect(await verifyLogin("alice", generated)).toBe(true);
    expect(await verifyLogin("alice", "initial-password-1")).toBe(false);
    fixture.answers.choose = async () => 1;
    fixture.answers.prompt = async () => "second-password-22";
    await action(screen, "p", fixture.ctx);
    expect(await verifyLogin("alice", "second-password-22")).toBe(true);
  } finally { setup.renderer.destroy(); }
});

test("removes a user after confirmation and warns before removing the last one", async () => {
  createUser("alice", "initial-password-1");
  createUser("bob", "initial-password-2");
  const { setup, fixture, screen } = await mounted();
  try {
    fixture.answers.confirm = async (options) => { expect(options.danger).toBe(true); expect(options.message).not.toContain("first access"); return true; };
    await action(screen, "d", fixture.ctx);
    expect(listUsers()).toHaveLength(1);
    fixture.answers.confirm = async (options) => { expect(options.title).toBe("Remove the last user"); expect(options.message).toContain("setup code"); return true; };
    await action(screen, "d", fixture.ctx);
    expect(listUsers()).toHaveLength(0);
    expect(fixture.notifications.at(-1)?.[0]).toContain("first access");
  } finally { setup.renderer.destroy(); }
});

for (const [index, choice] of TOKEN_VALIDITY.entries()) {
  test(`creates an API token with validity "${choice.label}" and shows it only in the secret dialog`, async () => {
    const { setup, fixture, screen, frame } = await mounted();
    try {
      await action(screen, "t", fixture.ctx);
      fixture.answers.prompt = async () => "n8n";
      let call = 0;
      fixture.answers.choose = async (options) => (++call === 1 ? 1 : (expect(options.title).toBe("Validity"), index));
      await action(screen, "a", fixture.ctx);
      const [token] = listApiTokens();
      expect(token?.name).toBe("n8n");
      expect(token?.scopes).toEqual(["read"]);
      if (choice.days === null) expect(token?.expiresAt).toBeNull();
      else expect(Math.round((Date.parse(token!.expiresAt!) - Date.now()) / 86_400_000)).toBe(choice.days);
      const value = fixture.secrets.at(-1)!.value;
      expect(value.startsWith(token!.prefix)).toBe(true);
      expect(await frame()).not.toContain(value);
    } finally { setup.renderer.destroy(); }
  });
}

test("rotates and revokes the selected token after confirmation", async () => {
  const created = createApiToken("ci", ["read", "write"], null);
  const { setup, fixture, screen } = await mounted();
  try {
    fixture.answers.confirm = async (options) => { expect(options.danger).toBe(true); return true; };
    await action(screen, "o", fixture.ctx);
    const [rotated] = listApiTokens();
    expect(rotated?.id).not.toBe(created.info.id);
    expect(rotated?.name).toBe("ci");
    expect(fixture.secrets.at(-1)!.value).not.toBe(created.token);
    await action(screen, "t", fixture.ctx);
    await action(screen, "d", fixture.ctx);
    expect(listApiTokens()).toHaveLength(0);
  } finally { setup.renderer.destroy(); }
});

test("disconnects the selected OAuth client after confirmation", async () => {
  await registerClient("claude.ai");
  const { setup, fixture, screen, frame } = await mounted();
  try {
    expect(await frame()).toContain("claude.ai");
    await action(screen, "c", fixture.ctx);
    fixture.answers.confirm = async (options) => { expect(options.confirmLabel).toBe("Disconnect"); return true; };
    await action(screen, "d", fixture.ctx);
    expect(listOAuthClients()).toHaveLength(0);
  } finally { setup.renderer.destroy(); }
});

test("cancelling any dialog leaves the vault untouched", async () => {
  createUser("alice", "initial-password-1");
  createApiToken("ci", ["read"], null);
  await registerClient("ChatGPT");
  const { setup, fixture, screen } = await mounted();
  try {
    const before = vault();
    const check = async (key: string, panel?: string) => {
      if (panel) await action(screen, panel, fixture.ctx);
      await action(screen, key, fixture.ctx);
      expect(vault()).toBe(before);
    };
    // Every dialog answers Esc (undefined / false) by default.
    await check("a", "u");
    fixture.answers.prompt = async () => "bob"; await check("a", "u");
    fixture.answers.choose = async () => 1; let n = 0; fixture.answers.prompt = async () => (++n === 1 ? "carol" : undefined); await check("a", "u");
    fixture.answers.choose = async () => undefined; await check("p", "u");
    fixture.answers.choose = async () => 1; fixture.answers.prompt = async () => undefined; await check("p", "u");
    await check("d", "u");
    fixture.answers.prompt = async () => undefined; await check("a", "t");
    fixture.answers.prompt = async () => "ci2"; fixture.answers.choose = async () => undefined; await check("a", "t");
    let c = 0; fixture.answers.choose = async () => (++c === 1 ? 0 : undefined); await check("a", "t");
    await check("o", "t");
    await check("d", "t");
    await check("d", "c");
    expect(listUsers()).toHaveLength(1);
    expect(listApiTokens()).toHaveLength(1);
    expect(listOAuthClients()).toHaveLength(1);
  } finally { setup.renderer.destroy(); }
});

test("a failed vault write becomes an error toast and keeps the screen", async () => {
  createUser("alice", "initial-password-1");
  const { setup, fixture, screen, frame } = await mounted();
  try {
    writeFileSync(paths.credentials(), "broken");
    fixture.answers.prompt = async () => "n8n";
    fixture.answers.choose = async () => 0;
    await action(screen, "t", fixture.ctx);
    await action(screen, "a", fixture.ctx);
    expect(fixture.notifications.at(-1)?.[1]).toBe("error");
    expect(fixture.secrets).toHaveLength(0);
    expect((await frame()).trim().length).toBeGreaterThan(0);
  } finally { setup.renderer.destroy(); }
});

test("a confirmed action applies to the item the dialog showed, even if the list changed", async () => {
  createUser("alice", "initial-password-1");
  createUser("bob", "initial-password-2");
  const { setup, fixture, screen } = await mounted();
  try {
    fixture.answers.confirm = async (options) => {
      expect(options.message).toContain("alice");
      // Another process adds a user and the watcher remounts the tab meanwhile.
      createUser("aaron", "initial-password-3");
      fixture.ctx.refresh();
      return true;
    };
    await action(screen, "d", fixture.ctx);
    expect(listUsers().map((u) => u.username).sort()).toEqual(["aaron", "bob"]);
  } finally { setup.renderer.destroy(); }
});

test("the last-user warning follows the vault while the confirmation is open", async () => {
  createUser("alice", "initial-password-1");
  const { setup, fixture, screen } = await mounted();
  try {
    // Last user when the dialog opens, no longer last when it is accepted.
    fixture.answers.confirm = async (options) => {
      expect(options.title).toBe("Remove the last user");
      createUser("bob", "initial-password-2");
      fixture.ctx.refresh();
      return true;
    };
    await action(screen, "d", fixture.ctx);
    expect(listUsers().map((u) => u.username)).toEqual(["bob"]);
    expect(fixture.notifications.at(-1)?.[0]).not.toContain("first access");

    // Becomes the last one meanwhile: a second dialog warns, and refusing it keeps the user.
    createUser("carol", "initial-password-3");
    fixture.ctx.refresh();
    const run = async (acceptWarning: boolean) => {
      const titles: string[] = [];
      let target = "";
      fixture.answers.confirm = async (options) => {
        titles.push(options.title);
        if (titles.length > 1) return acceptWarning;
        target = options.message.includes("bob") ? "bob" : "carol";
        removeUser(target === "bob" ? "carol" : "bob");
        fixture.ctx.refresh();
        return true;
      };
      await action(screen, "d", fixture.ctx);
      expect(titles).toEqual(["Remove user", "Remove the last user"]);
      return target;
    };
    const kept = await run(false);
    expect(listUsers().map((u) => u.username)).toEqual([kept]);
    createUser(kept === "bob" ? "carol" : "bob", "initial-password-4");
    fixture.ctx.refresh();
    await run(true);
    expect(listUsers()).toHaveLength(0);
    expect(fixture.notifications.at(-1)?.[0]).toContain("first access");
  } finally { setup.renderer.destroy(); }
});

// ------------------------------------------------------------------ shell

/** Plain text of the focused control and its children. */
function focusedText(setup: TestRendererSetup): string {
  const texts: string[] = [];
  const visit = (node: Renderable) => {
    if (node instanceof TextRenderable) texts.push(node.plainText);
    node.getChildren().forEach(visit);
  };
  const node = setup.renderer.currentFocusedRenderable;
  if (node) visit(node);
  return texts.join("");
}

async function settle(setup: TestRendererSetup): Promise<string> {
  await setup.renderOnce();
  await setup.renderOnce();
  return setup.captureCharFrame();
}

test("secret dialog hides the value until v, copies with c and wipes it on close", async () => {
  await withTui(async (setup) => {
    createApiToken("seed", ["read"], null);
    setup.mockInput.pressKey("u");
    setup.mockInput.pressKey("r");
    await settle(setup);
    setup.mockInput.pressKey("t");
    setup.mockInput.pressKey("o");
    let frame = await settle(setup);
    expect(frame).toContain("Rotate token");
    setup.mockInput.pressKey("y");
    frame = await settle(setup);
    const token = listApiTokens()[0]!;
    expect(frame).toContain("Token seed");
    expect(frame).toContain("••••");
    expect(frame).toContain("not shown again");
    // Only the public prefix (in the tokens table) is drawn, never the value.
    expect(frame.split(token.prefix).length - 1).toBe(1);
    let copied = "";
    const original = setup.renderer.copyToClipboardOSC52.bind(setup.renderer);
    setup.renderer.copyToClipboardOSC52 = (text: string) => { copied = text; return true; };
    setup.mockInput.pressKey("c");
    frame = await settle(setup);
    expect(copied.startsWith(token.prefix)).toBe(true);
    expect(frame).toContain("Sent to the terminal clipboard");
    expect(frame).not.toContain(copied);
    setup.mockInput.pressKey("v");
    frame = await settle(setup);
    expect(frame).toContain(copied);
    expect(frame).toContain("Hide");
    setup.mockInput.pressKey("v");
    frame = await settle(setup);
    expect(frame).not.toContain(copied);
    setup.mockInput.pressKey("v");
    await settle(setup);
    setup.mockInput.pressEscape();
    await Bun.sleep(45);
    frame = await settle(setup);
    expect(frame).not.toContain(copied);
    expect(frame).not.toContain("not shown again");
    setup.renderer.copyToClipboardOSC52 = original;
  }, "access");
});

test("Tab and Shift+Tab walk switches, rows and buttons of the Access tab in both directions", async () => {
  await withTui(async (setup) => {
    createUser("alice", "initial-password-1");
    createApiToken("ci", ["read"], null);
    setup.mockInput.pressKey("r");
    await settle(setup);
    const forward: string[] = [];
    for (let i = 0; i < 40; i++) {
      setup.mockInput.pressTab();
      await setup.renderOnce();
      forward.push(focusedText(setup));
    }
    expect(forward.some((t) => t.includes("alice"))).toBe(true);
    expect(forward.some((t) => t.includes("password"))).toBe(true);
    expect(forward.some((t) => t.includes("rotate"))).toBe(true);
    expect(forward.some((t) => t.includes("disconnect"))).toBe(true);
    const backward: string[] = [];
    for (let i = 0; i < 40; i++) {
      setup.mockInput.pressTab({ shift: true });
      await setup.renderOnce();
      backward.push(focusedText(setup));
    }
    expect(backward.some((t) => t.includes("rotate"))).toBe(true);
    expect(backward.some((t) => t.includes("alice"))).toBe(true);
    // Focusing a button of the tokens panel makes it the panel of `d`.
    while (!focusedText(setup).includes("revoke")) { setup.mockInput.pressTab(); await setup.renderOnce(); }
    setup.mockInput.pressKey("d");
    expect(await settle(setup)).toContain("Revoke token");
  }, "access");
});

for (const [width, height] of [[60, 20], [80, 24]] as const) {
  test(`Tab reaches the rows and buttons of each panel, one at a time, at ${width}×${height}`, async () => {
    await withTui(async (setup) => {
      createUser("alice", "initial-password-1");
      createApiToken("ci", ["read"], null);
      await registerClient("ChatGPT");
      setup.mockInput.pressKey("u");
      setup.mockInput.pressKey("r");
      await settle(setup);
      const step = async (shift: boolean) => { setup.mockInput.pressTab({ shift }); await setup.renderOnce(); };
      for (const [chip, row, control] of [["Users", "alice", "password"], ["API tokens", "ci", "rotate"], ["Connections", "ChatGPT", "disconnect"]] as const) {
        for (let i = 0; i < 40 && !focusedText(setup).includes(` ${chip} `); i++) await step(false);
        expect(focusedText(setup)).toContain(` ${chip} `);
        setup.mockInput.pressEnter();
        await settle(setup);
        for (const shift of [false, true]) {
          const seen: string[] = [];
          for (let i = 0; i < 40; i++) { await step(shift); seen.push(focusedText(setup)); }
          expect(seen.some((t) => t.includes(row) && !t.includes(` ${chip} `))).toBe(true);
          expect(seen.some((t) => t.includes(control))).toBe(true);
        }
      }
    }, "access", { width, height });
  });
}

test("the secret dialog runs its buttons with Tab, Shift+Tab and Enter", async () => {
  await withTui(async (setup) => {
    createApiToken("seed", ["read"], null);
    setup.mockInput.pressKey("u");
    setup.mockInput.pressKey("r");
    await settle(setup);
    setup.mockInput.pressKey("t");
    setup.mockInput.pressKey("o");
    await settle(setup);
    setup.mockInput.pressKey("y");
    expect(await settle(setup)).toContain("Show");
    setup.mockInput.pressTab();
    setup.mockInput.pressEnter();
    expect(await settle(setup)).toContain("Hide");
    setup.mockInput.pressTab({ shift: true });
    setup.mockInput.pressTab({ shift: true });
    setup.mockInput.pressEnter();
    expect(await settle(setup)).not.toContain("not shown again");
  }, "access");
});

for (const [width, height] of [[60, 16], [80, 24], [120, 36], [160, 45]] as const) {
  test(`Access renders every panel and state at ${width}×${height}`, async () => {
    await withTui(async (setup) => {
      setup.mockInput.pressKey("u");
      let frame = await settle(setup);
      expect(frame).toContain("No users yet");
      expect(frame).toContain("help");
      createUser("alice", "initial-password-1");
      createApiToken("n8n", ["read", "write"], null);
      await registerClient("ChatGPT");
      setup.mockInput.pressKey("r");
      frame = await settle(setup);
      expect(frame).toContain("alice");
      for (const key of ["t", "c"]) {
        setup.mockInput.pressKey(key);
        frame = await settle(setup);
      }
      expect(frame).toContain("ChatGPT");
      setup.mockInput.pressKey("t");
      frame = await settle(setup);
      expect(frame).toContain("n8n");
      for (const line of frame.split("\n")) expect(Bun.stringWidth(line)).toBeLessThanOrEqual(width);
      expect(frame).toContain("rotate");
      expect(frame).toContain("help");
    }, "access", { width, height });
  });
}

test("Server keeps address, state, counts and how to connect, without t, x and o", async () => {
  const keys = serverScreen.actions!.flatMap((a) => a.keys);
  for (const key of ["t", "x", "o"]) expect(keys).not.toContain(key);
  expect(keys).toContain("a");
  // Derived projects append their own tabs after these two.
  const ids = screens.map((s) => s.id);
  expect(ids.indexOf("access")).toBe(ids.indexOf("server") + 1);
  await withTui(async (setup) => {
    let frame = await settle(setup);
    expect(frame).toContain("manage access");
    expect(frame).not.toContain("new token");
    setup.mockInput.pressKey("a");
    frame = await settle(setup);
    expect(frame).toContain("USERS");
  }, "server");
});

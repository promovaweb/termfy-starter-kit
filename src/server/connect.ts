/**
 * Connectivity checks for ChatGPT and claude.ai (`server connect`,
 * spec 1.1.0). Verifies the public URL configuration, HTTPS, port 443,
 * `/healthz`, RFC 9728 protected resource metadata, RFC 8414 authorization
 * server metadata and the unauthenticated 401 challenge on `POST /mcp`.
 *
 * Never follows redirects, enforces a 5-second timeout per request and
 * never prints secrets. `fetch` is injectable for offline tests.
 */
import { manifest } from "../app/manifest.ts";
import { mcpResource, normalizeBase } from "../auth/index.ts";
import { defaultServerPort, getPath, readSettings } from "../config/settings.ts";

/** Outcome of a single connectivity check. */
export type ConnectCheckStatus = "ok" | "warn" | "fail" | "skipped";

/** One diagnostic check produced by `checkServerConnect`. */
export interface ConnectCheck {
  name: string;
  status: ConnectCheckStatus;
  detail: string;
  fix?: string;
}

/** Full report returned by `checkServerConnect` and `server connect --json`. */
export interface ConnectReport {
  ok: boolean;
  publicUrl: string | null;
  mcpUrl: string | null;
  checks: ConnectCheck[];
  steps: string[];
}

/** Fetch signature accepted by `checkServerConnect`. */
export type ConnectFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Options for `checkServerConnect`. */
export interface ConnectOptions {
  /** Overrides `server.public_url` from settings. */
  publicUrl?: string;
  /** Custom `fetch` implementation (for tests without external network). */
  fetch?: ConnectFetch;
  /** Timeout per HTTP request in milliseconds (default 5000). */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 5_000;

function isRedirect(status: number): boolean {
  return status >= 300 && status < 400;
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) {
    if (e.name === "TimeoutError" || e.name === "AbortError") return "request timed out";
    return e.message;
  }
  return String(e);
}

async function probe(doFetch: ConnectFetch, url: string, timeoutMs: number, init: RequestInit = {}): Promise<Response> {
  return doFetch(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Runs all `server connect` checks in order without following redirects. */
export async function checkServerConnect(options: ConnectOptions = {}): Promise<ConnectReport> {
  const settings = readSettings();
  const configured = (options.publicUrl ?? String(getPath(settings, "server.public_url") ?? "")).trim();
  const localPort = Number(getPath(settings, "server.port") ?? defaultServerPort());
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const doFetch = options.fetch ?? fetch;
  const checks: ConnectCheck[] = [];

  const add = (name: string, status: ConnectCheckStatus, detail: string, fix?: string) => {
    checks.push(fix ? { name, status, detail, fix } : { name, status, detail });
  };

  const skipRemaining = (reason: string) => {
    const names = ["https", "port-443", "healthz", "resource-metadata", "oauth-metadata", "mcp-challenge"];
    for (const name of names) {
      if (!checks.some((c) => c.name === name)) add(name, "skipped", reason);
    }
  };

  // 1. Public URL configured
  if (!configured) {
    add(
      "public-url",
      "fail",
      "server.public_url is not configured.",
      `Set it with "${manifest.bin} config set server.public_url https://your-host.example".`,
    );
    skipRemaining("Skipped because server.public_url is not configured.");
    return {
      ok: false,
      publicUrl: null,
      mcpUrl: null,
      checks,
      steps: [
        `Expose "${manifest.bin} serve" over HTTPS (for example: tailscale funnel --bg --https=443 http://127.0.0.1:${localPort}).`,
        `Save the public URL: ${manifest.bin} config set server.public_url https://your-host.example`,
        `Run "${manifest.bin} server connect" again to verify.`,
      ],
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(configured);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("protocol");
  } catch {
    add(
      "public-url",
      "fail",
      `Invalid public URL: ${configured}`,
      `Set a valid HTTPS URL with "${manifest.bin} config set server.public_url https://your-host.example".`,
    );
    skipRemaining("Skipped because server.public_url is invalid.");
    return {
      ok: false,
      publicUrl: null,
      mcpUrl: null,
      checks,
      steps: [
        `Fix the URL with "${manifest.bin} config set server.public_url https://your-host.example".`,
        `Run "${manifest.bin} server connect" again.`,
      ],
    };
  }

  const publicUrl = normalizeBase(`${parsed.origin}${parsed.pathname}`);
  const mcpUrl = mcpResource(publicUrl);
  add("public-url", "ok", publicUrl);

  // 2. HTTPS
  if (parsed.protocol === "https:") {
    add("https", "ok", "Uses HTTPS.");
  } else {
    add(
      "https",
      "fail",
      `Uses ${parsed.protocol.replace(":", "")}; ChatGPT and claude.ai require HTTPS.`,
      `Expose the server over HTTPS and run "${manifest.bin} config set server.public_url https://...".`,
    );
  }

  // 3. Port 443
  const effectivePort = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
  if (effectivePort === "443") {
    add("port-443", "ok", "Port 443.");
  } else {
    add(
      "port-443",
      "warn",
      `Uses port ${effectivePort}; port 443 is recommended for ChatGPT and claude.ai.`,
      `Expose the server on HTTPS port 443 (for example: tailscale funnel --bg --https=443 http://127.0.0.1:${localPort}).`,
    );
  }

  // 4. /healthz responds with this binary's name
  let healthOk = false;
  try {
    const res = await probe(doFetch, `${publicUrl}/healthz`, timeoutMs);
    if (isRedirect(res.status)) {
      add(
        "healthz",
        "fail",
        `/healthz redirected (HTTP ${res.status}); redirects are not followed.`,
        "Point server.public_url to the final HTTPS URL without redirects.",
      );
    } else if (!res.ok) {
      add(
        "healthz",
        "fail",
        `/healthz answered HTTP ${res.status}.`,
        `Make sure "${manifest.bin} serve" is running and forwarded at ${publicUrl}.`,
      );
    } else {
      const body = (await res.json().catch(() => null)) as { ok?: unknown; name?: unknown; version?: unknown } | null;
      if (body && body.name === manifest.bin) {
        healthOk = true;
        add("healthz", "ok", `${manifest.bin}${typeof body.version === "string" ? ` v${body.version}` : ""} answered at /healthz.`);
      } else {
        add(
          "healthz",
          "fail",
          `/healthz answered for "${typeof body?.name === "string" ? body.name : "unknown"}" instead of "${manifest.bin}".`,
          `Check that ${publicUrl} forwards to this "${manifest.bin} serve" instance.`,
        );
      }
    }
  } catch (e) {
    add(
      "healthz",
      "fail",
      `Could not reach ${publicUrl}/healthz: ${errorMessage(e)}.`,
      `Start "${manifest.bin} serve" and verify the tunnel or proxy reaches it.`,
    );
  }

  if (!healthOk) {
    skipRemaining("Skipped because /healthz did not succeed.");
    return {
      ok: false,
      publicUrl,
      mcpUrl,
      checks,
      steps: [
        `Start the server with "${manifest.bin} serve" and confirm the HTTPS tunnel reaches it.`,
        `Run "${manifest.bin} server connect" again.`,
      ],
    };
  }

  // 5. Protected resource metadata (RFC 9728)
  try {
    const res = await probe(doFetch, `${publicUrl}/.well-known/oauth-protected-resource/mcp`, timeoutMs);
    if (isRedirect(res.status)) {
      add(
        "resource-metadata",
        "fail",
        `Protected resource metadata redirected (HTTP ${res.status}).`,
        "Forward /.well-known/oauth-protected-resource/mcp without redirects.",
      );
    } else if (!res.ok) {
      add(
        "resource-metadata",
        "fail",
        `/.well-known/oauth-protected-resource/mcp answered HTTP ${res.status}.`,
        "Forward /.well-known/* to the server without authentication.",
      );
    } else {
      const body = (await res.json().catch(() => null)) as { resource?: unknown } | null;
      if (body?.resource === mcpUrl) {
        add("resource-metadata", "ok", `resource matches ${mcpUrl}.`);
      } else {
        add(
          "resource-metadata",
          "fail",
          `Expected resource "${mcpUrl}", got "${typeof body?.resource === "string" ? body.resource : "missing"}".`,
          `Set server.public_url to "${publicUrl}" and restart "${manifest.bin} serve".`,
        );
      }
    }
  } catch (e) {
    add(
      "resource-metadata",
      "fail",
      `Could not fetch protected resource metadata: ${errorMessage(e)}.`,
      `Check that ${publicUrl}/.well-known/oauth-protected-resource/mcp is reachable.`,
    );
  }

  // 6. Authorization server metadata (RFC 8414)
  try {
    const res = await probe(doFetch, `${publicUrl}/.well-known/oauth-authorization-server`, timeoutMs);
    if (isRedirect(res.status)) {
      add(
        "oauth-metadata",
        "fail",
        `OAuth metadata redirected (HTTP ${res.status}).`,
        "Forward /.well-known/oauth-authorization-server without redirects.",
      );
    } else if (!res.ok) {
      add(
        "oauth-metadata",
        "fail",
        `/.well-known/oauth-authorization-server answered HTTP ${res.status}.`,
        "Forward /.well-known/* to the server without authentication.",
      );
    } else {
      const body = (await res.json().catch(() => null)) as {
        issuer?: unknown;
        code_challenge_methods_supported?: unknown;
        registration_endpoint?: unknown;
      } | null;
      const problems: string[] = [];
      if (body?.issuer !== publicUrl) {
        problems.push(`issuer is "${typeof body?.issuer === "string" ? body.issuer : "missing"}" (expected "${publicUrl}")`);
      }
      if (!Array.isArray(body?.code_challenge_methods_supported) || !body.code_challenge_methods_supported.includes("S256")) {
        problems.push("PKCE S256 is missing");
      }
      if (typeof body?.registration_endpoint !== "string" || !body.registration_endpoint) {
        problems.push("registration_endpoint is missing");
      }
      if (problems.length) {
        add(
          "oauth-metadata",
          "fail",
          problems.join("; "),
          `Set server.public_url to "${publicUrl}" and restart "${manifest.bin} serve".`,
        );
      } else {
        add("oauth-metadata", "ok", `issuer ${publicUrl}, PKCE S256, client registration enabled.`);
      }
    }
  } catch (e) {
    add(
      "oauth-metadata",
      "fail",
      `Could not fetch OAuth metadata: ${errorMessage(e)}.`,
      `Check that ${publicUrl}/.well-known/oauth-authorization-server is reachable.`,
    );
  }

  // 7. POST /mcp without token answers 401 with resource_metadata
  try {
    const res = await probe(doFetch, mcpUrl, timeoutMs, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    if (isRedirect(res.status)) {
      add(
        "mcp-challenge",
        "fail",
        `POST /mcp redirected (HTTP ${res.status}).`,
        "Forward POST /mcp directly without redirects.",
      );
    } else if (res.status !== 401) {
      add(
        "mcp-challenge",
        "fail",
        `POST /mcp without a token returned HTTP ${res.status} instead of 401.`,
        "Ensure the proxy forwards POST /mcp and preserves 401 responses.",
      );
    } else {
      const wwwAuth = res.headers.get("www-authenticate") ?? "";
      const advertised = /resource_metadata="?([^",\s]+)"?/i.exec(wwwAuth)?.[1];
      const expected = `${publicUrl}/.well-known/oauth-protected-resource/mcp`;
      if (advertised === expected) {
        add("mcp-challenge", "ok", "401 with WWW-Authenticate resource_metadata.");
      } else if (advertised) {
        add(
          "mcp-challenge",
          "fail",
          `401 on POST /mcp points resource_metadata to "${advertised}" (expected "${expected}").`,
          `Set server.public_url to "${publicUrl}", restart "${manifest.bin} serve" and keep the proxy from rewriting WWW-Authenticate.`,
        );
      } else {
        add(
          "mcp-challenge",
          "fail",
          "401 on POST /mcp is missing resource_metadata in WWW-Authenticate.",
          "Ensure the proxy preserves the WWW-Authenticate header on 401 responses.",
        );
      }
    }
  } catch (e) {
    add(
      "mcp-challenge",
      "fail",
      `Could not reach ${mcpUrl}: ${errorMessage(e)}.`,
      `Check that ${mcpUrl} accepts POST requests through the proxy.`,
    );
  }

  const ok = checks.every((c) => c.status !== "fail");
  const steps = [
    `In ChatGPT or claude.ai, add a custom MCP connector with URL: ${mcpUrl}`,
    "Choose OAuth authentication (no API key to paste).",
    "Sign in with your web user and approve the requested scopes.",
  ];

  return { ok, publicUrl, mcpUrl, checks, steps };
}

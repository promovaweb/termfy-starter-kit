/**
 * Settings (spec 1.0.0-web-mode): the Public address card at the top
 * (`server.public_url`, applied without restarting unless locked by
 * `--public-url`) and every other `settings.toml` key with its type,
 * description and default. Booleans use a switch, closed lists a select,
 * the rest a text field saved per row.
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Globe, RotateCcw, Save, Search, Settings2 } from "lucide-react";
import { Badge, Card } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { toast } from "../components/app/toast";
import { api, ApiError, type ConfigEntry, type OverviewResponse } from "../lib/api";

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function PublicAddressCard({
  entry,
  overview,
  onSaved,
}: {
  entry: ConfigEntry;
  overview: OverviewResponse;
  onSaved: (entry: ConfigEntry) => Promise<void>;
}) {
  const configured = String(entry.value ?? "");
  const [draft, setDraft] = useState(configured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setDraft(configured);
  }, [configured]);

  const activeUrl = overview.server.publicUrl;
  const locked = overview.server.publicUrlLocked;
  const bin = overview.about.bin;
  const connected = overview.auth.connectedClients;
  const browserOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const activeOrigin = originOf(activeUrl);
  const notHttps = !activeUrl.startsWith("https://");
  const differsFromBrowser = Boolean(browserOrigin && activeOrigin && activeOrigin !== browserOrigin);
  const changed = draft.trim() !== configured.trim();
  // The server only accepts changes from the public address, so saving another
  // one through a proxy can leave this browser unable to undo it.
  const leavesBrowser = originOf(draft.trim()) !== browserOrigin;

  const commit = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const saved = await api.setConfig("server.public_url", value);
      setDraft(String(saved.value ?? ""));
      await onSaved(saved);
      toast("Public address saved", "ok");
    } catch (e) {
      const message = e instanceof ApiError ? e.message : String(e);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (locked || !changed) return;
    setError(null);
    if (connected > 0 || leavesBrowser) {
      setConfirmOpen(true);
      return;
    }
    void commit(draft);
  };

  return (
    <Card id="public-address" className="flex flex-col gap-4 p-5 scroll-mt-20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="size-4 text-muted-foreground" aria-hidden />
            <h2 className="text-section font-semibold">Public address</h2>
            {locked ? <Badge tone="outline">--public-url</Badge> : null}
          </div>
          <p className="text-body text-muted-foreground text-pretty">
            The address ChatGPT, claude.ai and generated links use to reach this server.
          </p>
        </div>
        <div className="flex flex-col items-start gap-0.5 text-meta sm:items-end">
          <span className="text-muted-foreground">In use</span>
          <code className="break-all font-mono text-code font-medium">{activeUrl}</code>
        </div>
      </div>

      {notHttps ? (
        <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-meta text-warning-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Not using HTTPS. ChatGPT and claude.ai require an HTTPS address behind a tunnel or reverse proxy.</span>
        </p>
      ) : null}

      {differsFromBrowser ? (
        <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-meta text-warning-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Differs from the address open in this browser (<code className="font-mono">{browserOrigin}</code>).
          </span>
        </p>
      ) : null}

      {locked ? (
        <div className="flex flex-col gap-2">
          <Input aria-label="Public address" value={activeUrl} readOnly disabled className="font-mono text-code" />
          <p className="text-meta text-muted-foreground">
            Set by the <code className="font-mono">--public-url</code> flag for this run. Restart without the flag to change it here.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              aria-label="Public address"
              placeholder="https://tools.example.com"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={Boolean(error)}
              className="font-mono text-code sm:flex-1"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy || !browserOrigin}
                onClick={() => {
                  setDraft(browserOrigin);
                  if (error) setError(null);
                }}
              >
                Use this address
              </Button>
              <Button type="submit" size="sm" variant={changed ? "primary" : "secondary"} disabled={!changed} loading={busy}>
                <Save aria-hidden /> Save
              </Button>
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-meta text-danger-foreground">
              {error}
            </p>
          ) : (
            <p className="text-meta text-muted-foreground">
              Leave empty to use the local listen address. Takes effect immediately without restarting.
            </p>
          )}
        </form>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          title="Change public address?"
          description={
            connected > 0
              ? `${connected} connected ${connected === 1 ? "app" : "apps"} will need to reconnect, because sign-ins are issued for the previous address.`
              : "Check the new address before saving."
          }
          footer={
            <>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button type="button" variant="destructive" loading={busy} onClick={() => void commit(draft)}>
                Change address
              </Button>
            </>
          }
        >
          <p className="text-meta text-muted-foreground">
            New value: <code className="break-all font-mono text-code text-foreground">{draft.trim() || "local listen address"}</code>
          </p>
          {leavesBrowser ? (
            <p className="mt-2 text-meta text-warning-foreground text-pretty">
              This is not the address open in this browser. After saving, make changes from the new address. If it does not open, run{" "}
              <code className="break-all font-mono text-code">{bin} config set server.public_url {browserOrigin}</code>.
            </p>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Row({ entry, onSaved }: { entry: ConfigEntry; onSaved: (e: ConfigEntry) => void }) {
  const [draft, setDraft] = useState(String(entry.value ?? ""));
  const [busy, setBusy] = useState(false);
  const changed = draft !== String(entry.value ?? "");
  const isDefault = JSON.stringify(entry.value) === JSON.stringify(entry.default);

  const save = async (value: string) => {
    setBusy(true);
    try {
      const saved = await api.setConfig(entry.key, value);
      onSaved(saved);
      setDraft(String(saved.value ?? ""));
      toast(`${entry.key} saved`, "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const control =
    entry.type === "boolean" ? (
      <Switch aria-label={entry.key} checked={entry.value === true} disabled={busy} onCheckedChange={(on) => save(on ? "true" : "false")} />
    ) : entry.values?.length ? (
      <Select aria-label={entry.key} value={String(entry.value)} onValueChange={(v) => save(v)} options={entry.values.map((v) => ({ value: v, label: v }))} className="w-48" />
    ) : (
      <form
        className="flex w-full max-w-md items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save(draft);
        }}
      >
        <Input aria-label={entry.key} value={draft} onChange={(e) => setDraft(e.target.value)} inputMode={entry.type === "number" ? "decimal" : undefined} className="font-mono text-code" />
        <Button type="submit" size="sm" variant={changed ? "primary" : "secondary"} disabled={!changed} loading={busy} aria-label={`Save ${entry.key}`}>
          <Save aria-hidden />
        </Button>
      </form>
    );

  return (
    <li className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between md:gap-8">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <code className="font-mono text-code font-medium">{entry.key}</code>
          <Badge tone="outline">{entry.type}</Badge>
          {!isDefault ? <Badge tone="accent">changed</Badge> : null}
        </span>
        <p className="max-w-2xl text-meta text-muted-foreground text-pretty">{entry.description}</p>
        {!isDefault ? (
          <button type="button" onClick={() => save(String(entry.default ?? ""))} className="inline-flex w-fit items-center gap-1 text-meta text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            <RotateCcw className="size-3" aria-hidden /> Back to default ({String(entry.default ?? "empty") || "empty"})
          </button>
        ) : null}
      </div>
      <div className="shrink-0 md:flex md:justify-end">{control}</div>
    </li>
  );
}

/** Settings page. */
export function SettingsPage() {
  const load = useCallback(async () => {
    const [config, overview] = await Promise.all([api.config(), api.overview()]);
    return { config, overview };
  }, []);
  const { data, error, reload } = useLoad(load);
  const [entries, setEntries] = useState<ConfigEntry[] | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [query, setQuery] = useState("");

  const list = entries ?? data?.config ?? null;
  const currentOverview = overview ?? data?.overview ?? null;
  const publicUrlEntry = useMemo(() => list?.find((e) => e.key === "server.public_url") ?? null, [list]);

  useEffect(() => {
    if (!publicUrlEntry) return;
    if (typeof window !== "undefined" && window.location.hash === "#public-address") {
      document.getElementById("public-address")?.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }, [Boolean(publicUrlEntry)]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, ConfigEntry[]>();
    for (const entry of list ?? []) {
      if (entry.key === "server.public_url") continue;
      if (q && !entry.key.includes(q) && !entry.description.toLowerCase().includes(q)) continue;
      const group = entry.key.split(".")[0]!;
      map.set(group, [...(map.get(group) ?? []), entry]);
    }
    return [...map];
  }, [list, query]);

  const saved = (entry: ConfigEntry) => setEntries((list ?? []).map((e) => (e.key === entry.key ? entry : e)));
  const savedPublicUrl = async (entry: ConfigEntry) => {
    saved(entry);
    const nextOverview = await api.overview().catch(() => null);
    if (nextOverview) setOverview(nextOverview);
  };

  return (
    <Page title="Settings" description="Preferences in settings.toml, in plain text. Secrets never go here: they live in Credentials.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {publicUrlEntry && currentOverview ? (
        <PublicAddressCard entry={publicUrlEntry} overview={currentOverview} onSaved={savedPublicUrl} />
      ) : !error ? (
        <Skeleton className="h-44" />
      ) : null}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="Filter settings" placeholder="Filter by key or description" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
      </div>
      {!list ? (
        <Skeleton className="h-64" />
      ) : groups.length === 0 ? (
        <EmptyState icon={Settings2} title="No setting matches" description="Change the filter to see every key." action={<Button onClick={() => setQuery("")}>Clear filter</Button>} />
      ) : (
        groups.map(([group, items]) => (
          <Card key={group} className="px-5">
            <h2 className="border-b border-border py-3 text-label font-semibold tracking-wide text-muted-foreground uppercase">{group}</h2>
            <ul className="divide-y divide-border">
              {items.map((entry) => (
                <Row key={entry.key} entry={entry} onSaved={saved} />
              ))}
            </ul>
          </Card>
        ))
      )}
    </Page>
  );
}

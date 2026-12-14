/**
 * Settings (spec 1.0.0-web-mode): every `settings.toml` key with its type,
 * description and default. Booleans use a switch, closed lists a select,
 * the rest a text field saved per row. Changes to `server.*` apply on the
 * next start of `serve`.
 */
import { useMemo, useState } from "react";
import { RotateCcw, Save, Search, Settings2 } from "lucide-react";
import { Badge, Card } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { toast } from "../components/app/toast";
import { api, ApiError, type ConfigEntry } from "../lib/api";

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
  const { data, error, reload } = useLoad(api.config);
  const [entries, setEntries] = useState<ConfigEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const list = entries ?? data;
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, ConfigEntry[]>();
    for (const entry of list ?? []) {
      if (q && !entry.key.includes(q) && !entry.description.toLowerCase().includes(q)) continue;
      const group = entry.key.split(".")[0]!;
      map.set(group, [...(map.get(group) ?? []), entry]);
    }
    return [...map];
  }, [list, query]);

  const saved = (entry: ConfigEntry) => setEntries((list ?? []).map((e) => (e.key === entry.key ? entry : e)));

  return (
    <Page title="Settings" description="Preferences in settings.toml, in plain text. Secrets never go here: they live in Credentials.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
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

/**
 * Tools (spec 1.0.0-web-mode): every MCP tool of the binary, filterable,
 * with a run panel. The form comes from the tool's JSON Schema (text,
 * number, switch, choice); other shapes take JSON. The result shows the
 * text and the structured data. Tools that change data are marked.
 */
import { useMemo, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { Play, Search, Wrench } from "lucide-react";
import { Badge, Card } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, SheetContent } from "../components/ui/dialog";
import { Field, Input, Textarea } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { api, ApiError, type ToolCallResponse, type ToolSummary } from "../lib/api";
import { listItem, listParent } from "../lib/motion";

interface Property {
  type?: string | string[];
  enum?: unknown[];
  description?: string;
  default?: unknown;
}

function simpleProperties(schema: Record<string, unknown>): Array<[string, Property]> | null {
  const props = (schema.properties ?? {}) as Record<string, Property>;
  const entries = Object.entries(props);
  const simple = entries.every(([, p]) => p.enum || ["string", "number", "integer", "boolean"].includes(String(p.type)));
  return simple ? entries : null;
}

function RunPanel({ tool, onClose }: { tool: ToolSummary; onClose: () => void }) {
  const props = simpleProperties(tool.inputSchema);
  const required = new Set((tool.inputSchema.required as string[] | undefined) ?? []);
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries((props ?? []).filter(([, p]) => p.default !== undefined).map(([k, p]) => [k, p.default])));
  const [raw, setRaw] = useState("{}");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ToolCallResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let args: Record<string, unknown>;
      if (props) {
        args = {};
        for (const [key, p] of props) {
          const value = values[key];
          if (value === undefined || value === "") continue;
          args[key] = p.type === "number" || p.type === "integer" ? Number(value) : value;
        }
      } else {
        args = JSON.parse(raw || "{}") as Record<string, unknown>;
      }
      setResult(await api.callTool(tool.name, args));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : e instanceof SyntaxError ? "The arguments are not valid JSON." : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <SheetContent title={tool.title ?? tool.name} description={tool.description} className="w-[min(40rem,calc(100%-2rem))] overflow-y-auto">
        <form onSubmit={run} className="flex flex-col gap-4">
          {props && props.length === 0 ? <p className="text-body text-muted-foreground">This tool takes no arguments.</p> : null}
          {props?.map(([key, p]) => {
            const id = `arg-${key}`;
            const label = `${key}${required.has(key) ? "" : ""}`;
            if (p.type === "boolean") {
              return (
                <div key={key} className="flex items-start justify-between gap-4">
                  <span className="flex flex-col">
                    <label htmlFor={id} className="text-body font-medium">{label}</label>
                    {p.description ? <span className="text-meta text-muted-foreground">{p.description}</span> : null}
                  </span>
                  <Switch id={id} checked={values[key] === true} onCheckedChange={(on) => setValues((v) => ({ ...v, [key]: on }))} />
                </div>
              );
            }
            return (
              <Field key={key} label={label} htmlFor={id} description={p.description} optional={!required.has(key)}>
                {p.enum ? (
                  <Select id={id} value={values[key] === undefined ? undefined : String(values[key])} onValueChange={(value) => setValues((v) => ({ ...v, [key]: value }))} placeholder="Choose" options={p.enum.map((e) => ({ value: String(e), label: String(e) }))} />
                ) : (
                  <Input id={id} inputMode={p.type === "number" || p.type === "integer" ? "decimal" : undefined} value={String(values[key] ?? "")} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} />
                )}
              </Field>
            );
          })}
          {!props ? (
            <Field label="Arguments (JSON)" htmlFor="raw" description="This tool takes nested values; write them as a JSON object.">
              <Textarea id="raw" rows={8} value={raw} onChange={(e) => setRaw(e.target.value)} className="font-mono text-code" />
            </Field>
          ) : null}
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={busy}>
              <Play aria-hidden /> Run
            </Button>
          </div>
        </form>
        {error ? <ErrorBanner message={error} /> : null}
        {result ? (
          <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-body font-semibold">
              Result {result.isError ? <Badge className="bg-danger-soft text-danger-foreground">error</Badge> : <Badge tone="accent">ok</Badge>}
            </h3>
            <pre className="max-h-96 overflow-auto rounded-md border border-border bg-muted/60 p-3 font-mono text-code whitespace-pre-wrap">{result.data !== undefined ? JSON.stringify(result.data, null, 2) : result.text || "(empty)"}</pre>
          </motion.section>
        ) : null}
      </SheetContent>
    </Dialog>
  );
}

/** Tools page. */
export function ToolsPage() {
  const { data, error, reload } = useLoad(api.tools);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ToolSummary | null>(null);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((t) => !q || t.name.includes(q) || t.description.toLowerCase().includes(q));
  }, [data, query]);

  return (
    <Page title="Tools" description="The same tools agents call over MCP. Run one here to see what it returns.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="Filter tools" placeholder="Filter by name or description" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
      </div>
      {!data ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Wrench} title="No tool matches" description="Change the filter to see every tool." action={<Button onClick={() => setQuery("")}>Clear filter</Button>} />
      ) : (
        <motion.ul variants={listParent} initial="hidden" animate="show" className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((tool) => (
            <motion.li key={tool.name} variants={listItem}>
              <Card className="flex h-full flex-col gap-3 p-4 transition-[border-color] hover:border-primary/40">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-mono text-code font-medium">{tool.name}</span>
                    {tool.title ? <span className="text-meta text-muted-foreground">{tool.title}</span> : null}
                  </span>
                  {tool.readOnly ? <Badge tone="outline">reads</Badge> : <Badge className="bg-warning-soft text-warning-foreground">changes data</Badge>}
                </div>
                <p className="line-clamp-3 flex-1 text-body text-muted-foreground">{tool.description}</p>
                <div>
                  <Button size="sm" onClick={() => setOpen(tool)}>
                    <Play aria-hidden /> Run
                  </Button>
                </div>
              </Card>
            </motion.li>
          ))}
        </motion.ul>
      )}
      {open ? <RunPanel tool={open} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}

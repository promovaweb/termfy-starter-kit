/**
 * API console (spec 1.2.0-api-console): pick an operation of `/api/v1` or a
 * tool, edit the request, send it with the session or with a pasted token
 * and read status, time, headers and body. Requests only reach this server.
 * The token and the recent list live in memory and vanish on reload.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Copy, Search, SearchX, Send, TerminalSquare } from "lucide-react";
import { Badge, Card, Kbd } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { Field, Input, Textarea } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { toast } from "../components/app/toast";
import { api } from "../lib/api";
import { fillPath, readOperations, requestProblem, sampleBody, sendRequest, toCurl, type ConsoleAuth, type ConsoleRequest, type ConsoleResponse, type Operation } from "../lib/console";
import { cn } from "../lib/utils";

const METHOD_TONE: Record<string, string> = {
  GET: "bg-success-soft text-success-foreground",
  DELETE: "bg-danger-soft text-danger-foreground",
};

function Method({ method }: { method: string }) {
  return <Badge className={cn("w-14 shrink-0 justify-center font-mono", METHOD_TONE[method] ?? "bg-warning-soft text-warning-foreground")}>{method}</Badge>;
}

interface Recent {
  request: ConsoleRequest;
  operation: string;
  status: number;
  milliseconds: number;
}

function OperationList({ operations, selected, onSelect }: { operations: Operation[]; selected: string; onSelect: (operation: Operation) => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = operations.filter((o) => !q || o.id.toLowerCase().includes(q) || o.summary.toLowerCase().includes(q));
  return (
    <Card className="flex min-h-0 flex-col gap-3 p-3 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6.5rem)]">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="Filter operations" placeholder="Filter by path or purpose" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
      </div>
      <div className="flex max-h-72 min-h-0 flex-col gap-4 overflow-y-auto xl:max-h-none">
        {filtered.length === 0 ? <EmptyState icon={SearchX} title="No operation matches" description="Change the filter to see every operation." /> : null}
        {(["API", "Tools"] as const).map((group) => {
          const items = filtered.filter((o) => o.group === group);
          if (!items.length) return null;
          return (
            <section key={group} className="flex flex-col gap-1">
              <h2 className="px-2 text-label font-semibold text-muted-foreground">{group}</h2>
              <ul className="flex flex-col gap-0.5">
                {items.map((operation) => (
                  <li key={operation.id}>
                    <button
                      type="button"
                      aria-current={operation.id === selected || undefined}
                      onClick={() => onSelect(operation)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors duration-(--dur-micro) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                        operation.id === selected ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                      )}
                    >
                      <Method method={operation.method} />
                      <span className="min-w-0 truncate font-mono text-code" title={operation.path}>{operation.path.replace("/api/v1", "")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

function ResponsePanel({ response }: { response: ConsoleResponse }) {
  const ok = response.status < 400;
  const copy = () => navigator.clipboard.writeText(response.text).then(() => toast("Response copied", "ok"), () => toast("The browser refused the clipboard. Select the text and copy it.", "error"));
  return (
    <Card className="flex flex-col gap-1 p-4">
      <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-section font-semibold">Response</h2>
        <Badge className={ok ? "bg-success-soft text-success-foreground" : "bg-danger-soft text-danger-foreground"}>{`${response.status} ${response.statusText}`.trim()}</Badge>
        <span className="tabular text-meta text-muted-foreground">{response.milliseconds} ms</span>
        <span className="tabular text-meta text-muted-foreground">{response.bytes.toLocaleString()} bytes</span>
      </div>
      <Tabs defaultValue="body">
        <div className="flex items-end justify-between gap-3">
          <TabsList className="flex-1">
            <TabsTrigger value="body">Body</TabsTrigger>
            <TabsTrigger value="headers">Headers</TabsTrigger>
          </TabsList>
          <Button size="sm" variant="ghost" onClick={copy} disabled={!response.text}><Copy aria-hidden /> Copy</Button>
        </div>
        <TabsContent value="body">
          <pre tabIndex={0} className="max-h-[32rem] overflow-auto rounded-md border border-border bg-muted/60 p-3 font-mono text-code break-words whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-ring">{response.text || "(empty body)"}</pre>
        </TabsContent>
        <TabsContent value="headers">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-1 font-mono text-code sm:grid-cols-[max-content_minmax(0,1fr)]">
            {response.headers.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

/** Console page. */
export function ConsolePage() {
  const { data, error, reload } = useLoad(api.openapi);
  const operations = useMemo(() => readOperations(data), [data]);
  const [selected, setSelected] = useState<Operation | null>(null);
  const [method, setMethod] = useState("GET");
  const [path, setPath] = useState("");
  const [params, setParams] = useState<Record<string, string>>({});
  const [body, setBody] = useState("");
  const [authKind, setAuthKind] = useState<ConsoleAuth["kind"]>("session");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [response, setResponse] = useState<ConsoleResponse | null>(null);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [confirming, setConfirming] = useState<ConsoleRequest | null>(null);
  const abort = useRef<AbortController | null>(null);

  const select = (operation: Operation) => {
    setSelected(operation);
    setMethod(operation.method);
    setPath(operation.path);
    setParams({});
    setBody(sampleBody(operation) ?? "");
    setProblem(null);
    setResponse(null);
  };

  useEffect(() => {
    if (!selected && operations.length) select(operations.find((o) => o.path === "/api/v1/overview") ?? operations[0]!);
  }, [operations, selected]);
  useEffect(() => () => abort.current?.abort(), []);

  const request: ConsoleRequest = {
    method,
    path: fillPath(path.trim(), params),
    body: method === "GET" ? null : body,
    auth: authKind === "token" ? { kind: "token", token } : { kind: authKind },
  };

  const send = async (target: ConsoleRequest) => {
    setConfirming(null);
    setBusy(true);
    setProblem(null);
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      const answer = await sendRequest(target, controller.signal);
      setResponse(answer);
      setRecent((list) => [{ request: { ...target, auth: { kind: "session" as const } }, operation: selected?.id ?? "", status: answer.status, milliseconds: answer.milliseconds }, ...list].slice(0, 10));
      // Logging out from here ends the session of the whole app.
      if (target.auth.kind === "session" && target.method === "DELETE" && target.path === "/api/v1/session" && answer.status < 400) window.dispatchEvent(new Event("session-expired"));
    } catch {
      if (!controller.signal.aborted) setProblem("The server did not answer. Check that it is still running.");
    } finally {
      if (abort.current === controller) setBusy(false);
    }
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    const reason = requestProblem(request);
    if (reason) return setProblem(reason);
    if (request.method === "DELETE") return setConfirming(request);
    void send(request);
  };
  const shortcut = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      submit();
    }
  };
  const copyCurl = () => navigator.clipboard.writeText(toCurl(request, location.origin)).then(() => toast("curl copied; it reads the token from $API_TOKEN", "ok"), () => toast("The browser refused the clipboard.", "error"));
  const names = [...new Set([...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!))];

  return (
    <Page title="API console" description="Try the HTTP API of this server. Every route and every tool shows up here, and the calls are real: they change real data.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data && !error ? <div className="grid grid-cols-1 gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]"><Skeleton className="h-96" /><Skeleton className="h-96" /></div> : null}
      {data && selected ? (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <OperationList operations={operations} selected={selected.id} onSelect={select} />
          <div className="flex min-w-0 flex-col gap-4">
            <Card className="p-4">
              <form onSubmit={submit} onKeyDown={shortcut} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-body text-muted-foreground">{selected.summary}</p>
                  {selected.scope ? <Badge tone="outline">scope: {selected.scope}</Badge> : null}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Select aria-label="Method" value={method} onValueChange={setMethod} options={["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => ({ value: m, label: m }))} className="font-mono sm:w-28 sm:shrink-0" />
                  <Input aria-label="Path" value={path} onChange={(e) => setPath(e.target.value)} spellCheck={false} autoCapitalize="off" className="font-mono text-code" />
                  <Button type="submit" variant="primary" loading={busy}><Send aria-hidden /> Send</Button>
                </div>
                {names.length ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {names.map((name) => (
                      <Field key={name} label={name} htmlFor={`param-${name}`}>
                        <Input id={`param-${name}`} value={params[name] ?? ""} onChange={(e) => setParams((p) => ({ ...p, [name]: e.target.value }))} className="font-mono text-code" />
                      </Field>
                    ))}
                  </div>
                ) : null}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Sign as" htmlFor="console-auth">
                    <Select id="console-auth" value={authKind} onValueChange={(v) => setAuthKind(v as ConsoleAuth["kind"])} options={[{ value: "session", label: "My session" }, { value: "token", label: "API token" }, { value: "none", label: "Nobody" }]} />
                  </Field>
                  {authKind === "token" ? (
                    <Field label="Token" htmlFor="console-token" description="Kept in memory only.">
                      <Input id="console-token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} className="font-mono text-code" />
                    </Field>
                  ) : null}
                </div>
                {method !== "GET" ? (
                  <Field label="Body (JSON)" htmlFor="console-body" optional={!selected.body}>
                    <Textarea id="console-body" rows={8} spellCheck={false} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-code" />
                  </Field>
                ) : null}
                {problem ? <p role="alert" className="text-body text-danger-foreground">{problem}</p> : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="hidden items-center gap-1 text-meta text-muted-foreground sm:flex"><Kbd>Ctrl</Kbd><Kbd>Enter</Kbd> sends</span>
                  <Button size="sm" variant="ghost" onClick={copyCurl}><TerminalSquare aria-hidden /> Copy as curl</Button>
                </div>
              </form>
            </Card>
            {response ? <ResponsePanel key={recent.length ? `${recent[0]!.request.path}${response.milliseconds}` : "r"} response={response} /> : <EmptyState icon={Send} title="No response yet" description="Send the request to see the status, the headers and the body." />}
            {recent.length ? (
              <Card className="flex flex-col gap-2 p-4">
                <h2 className="text-section font-semibold">Recent</h2>
                <ul className="flex flex-col gap-0.5">
                  {recent.map((item, index) => (
                    <li key={recent.length - index}>
                      <button
                        type="button"
                        onClick={() => {
                          const operation = operations.find((o) => o.id === item.operation);
                          if (operation) setSelected(operation);
                          setMethod(item.request.method);
                          setPath(item.request.path);
                          setParams({});
                          setBody(item.request.body ?? "");
                          setProblem(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <Method method={item.request.method} />
                        <span className="min-w-0 flex-1 truncate font-mono text-code">{item.request.path}</span>
                        <span className={cn("tabular text-meta", item.status < 400 ? "text-success-foreground" : "text-danger-foreground")}>{item.status}</span>
                        <span className="tabular hidden text-meta text-muted-foreground sm:inline">{item.milliseconds} ms</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}
      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        {confirming ? (
          <DialogContent
            title="Send this DELETE?"
            description={`${confirming.path} removes real data of this server.`}
            footer={<><Button onClick={() => setConfirming(null)}>Cancel</Button><Button variant="destructive" onClick={() => void send(confirming)}>Send DELETE</Button></>}
          >
            {null}
          </DialogContent>
        ) : null}
      </Dialog>
    </Page>
  );
}

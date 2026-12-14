/**
 * API tokens (spec 1.0.0-web-mode): tokens for agents and automations that
 * call `/mcp` and `/api/v1`. Creation follows plan, confirmation and
 * result: name, permissions and expiry, then the value shown once with a
 * copy button. Revoking asks for confirmation.
 */
import { useState, type FormEvent } from "react";
import { KeyRound, Plus, Trash2 } from "lucide-react";
import { Badge, Card } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { Field, Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { DataTable } from "../components/ui/table";
import { CopyField, ErrorBanner, Page, useLoad, when } from "../components/app/page";
import { toast } from "../components/app/toast";
import { api, ApiError, type ApiTokenInfo, type Scope, type TokenCreateResponse } from "../lib/api";

const SCOPES: Array<{ scope: Scope; title: string; detail: string }> = [
  { scope: "read", title: "Read", detail: "List tools and call the ones that only read." },
  { scope: "write", title: "Change data", detail: "Call tools that create, change or delete." },
  { scope: "admin", title: "Administer", detail: "Manage tokens, settings and credentials through the API." },
];

const EXPIRY = [
  { value: "0", label: "Never" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
];

function CreateDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<Scope[]>(["read", "write"]);
  const [expiry, setExpiry] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<TokenCreateResponse | null>(null);

  const reset = () => {
    setName("");
    setScopes(["read", "write"]);
    setExpiry("0");
    setError(null);
    setCreated(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError("Give the token a name that says where it is used.");
    if (!scopes.length) return setError("Choose at least one permission.");
    setBusy(true);
    setError(null);
    try {
      const days = Number(expiry);
      const expiresAt = days ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
      setCreated(await api.createToken(name.trim(), scopes, expiresAt));
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      {created ? (
        <DialogContent title="Token created" description="Copy it now: this is the only time it is shown." footer={<Button variant="primary" onClick={() => { onOpenChange(false); reset(); }}>Done</Button>}>
          <CopyField label="API token" value={created.token} />
          <p className="text-meta text-muted-foreground">Send it as <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>.</p>
        </DialogContent>
      ) : (
        <DialogContent title="New API token" description="For an agent, a script or an automation that calls this server.">
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            {error ? <ErrorBanner message={error} /> : null}
            <Field label="Name" htmlFor="token-name" description="Where the token is used, such as n8n, ci or laptop.">
              <Input id="token-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-body font-medium">Permissions</legend>
              {SCOPES.map(({ scope, title, detail }) => (
                <label key={scope} className="flex items-start justify-between gap-4 rounded-md border border-border px-3 py-2">
                  <span className="flex flex-col">
                    <span className="text-body font-medium">{title}</span>
                    <span className="text-meta text-muted-foreground">{detail}</span>
                  </span>
                  <Switch aria-label={title} checked={scopes.includes(scope)} onCheckedChange={(on) => setScopes((s) => (on ? [...new Set([...s, scope])] : s.filter((x) => x !== scope)))} />
                </label>
              ))}
            </fieldset>
            <Field label="Expires" htmlFor="token-expiry">
              <Select id="token-expiry" value={expiry} onValueChange={setExpiry} options={EXPIRY} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={busy}>Create token</Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Tokens page. */
export function TokensPage() {
  const { data, error, reload } = useLoad(api.tokens);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiTokenInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const revoke = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await api.revokeToken(revoking.id);
      toast(`Token "${revoking.name}" revoked`, "ok");
      setRevoking(null);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="API tokens"
      description="Keys for agents and automations that call /mcp and /api/v1. Only their hashes are stored, in the encrypted vault."
      actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus aria-hidden /> New token</Button>}
    >
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data ? (
        <Skeleton className="h-48" />
      ) : data.length === 0 ? (
        <EmptyState icon={KeyRound} title="No tokens yet" description="Create one for each place that calls this server, so each can be revoked alone." action={<Button variant="primary" onClick={() => setCreating(true)}><Plus aria-hidden /> New token</Button>} />
      ) : (
        <Card className="overflow-hidden">
          <DataTable
            rows={data}
            rowKey={(t) => t.id}
            primaryKey="name"
            caption="API tokens"
            columns={[
              { key: "name", header: "Name", cell: (t) => <span className="font-medium">{t.name}</span>, sortValue: (t) => t.name },
              { key: "prefix", header: "Starts with", cell: (t) => <span className="font-mono text-code">{t.prefix}…</span>, hideOnMobile: true },
              { key: "scopes", header: "Permissions", cell: (t) => <span className="flex flex-wrap gap-1">{t.scopes.map((s) => <Badge key={s} tone={s === "admin" ? "accent" : "outline"}>{s}</Badge>)}</span> },
              { key: "used", header: "Last used", cell: (t) => when(t.lastUsedAt), sortValue: (t) => t.lastUsedAt ?? "", hideOnMobile: true },
              { key: "expires", header: "Expires", cell: (t) => (t.expiresAt ? when(t.expiresAt) : "never"), hideOnMobile: true },
              { key: "actions", header: "", align: "right", cell: (t) => <Button size="sm" variant="destructive-outline" onClick={() => setRevoking(t)}><Trash2 aria-hidden /> Revoke</Button> },
            ]}
          />
        </Card>
      )}
      <CreateDialog open={creating} onOpenChange={setCreating} onCreated={reload} />
      <Dialog open={revoking !== null} onOpenChange={(v) => !v && setRevoking(null)}>
        {revoking ? (
          <DialogContent
            title={`Revoke "${revoking.name}"?`}
            description="Every client using this token stops working at once. This cannot be undone."
            footer={<><Button onClick={() => setRevoking(null)}>Cancel</Button><Button variant="destructive" loading={busy} onClick={revoke}>Revoke token</Button></>}
          >
            {null}
          </DialogContent>
        ) : null}
      </Dialog>
    </Page>
  );
}

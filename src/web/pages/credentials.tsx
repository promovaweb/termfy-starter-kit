/**
 * Credentials (spec 1.0.0-web-mode): the encrypted vault, by name with the
 * value masked. A value is typed in a password field and never comes back
 * from the server; replacing it uses the same form. Removing asks first.
 */
import { useState, type FormEvent } from "react";
import { Lock, Plus, Trash2 } from "lucide-react";
import { Card } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { Field, Input } from "../components/ui/input";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { toast } from "../components/app/toast";
import { api, ApiError, type CredentialEntry } from "../lib/api";

function SetDialog({ initialName, onClose, onSaved }: { initialName: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(initialName);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !value) return setError("Type the name and the value.");
    setBusy(true);
    try {
      await api.setCredential(name.trim(), value);
      toast(`Credential "${name.trim()}" saved`, "ok");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent title={initialName ? `Replace ${initialName}` : "New credential"} description="The value is encrypted before it is written and is never shown again.">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {error ? <ErrorBanner message={error} /> : null}
          <Field label="Name" htmlFor="cred-name" description="Lower-case letters, digits, dot, hyphen and underscore, such as openai.api_key.">
            <Input id="cred-name" value={name} readOnly={Boolean(initialName)} autoFocus={!initialName} onChange={(e) => setName(e.target.value)} className="font-mono" />
          </Field>
          <Field label="Value" htmlFor="cred-value">
            <Input id="cred-value" type="password" autoComplete="off" autoFocus={Boolean(initialName)} value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Credentials page. */
export function CredentialsPage() {
  const { data, error, reload } = useLoad(api.credentials);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CredentialEntry | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.removeCredential(removing.name);
      toast(`Credential "${removing.name}" removed`, "ok");
      setRemoving(null);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Credentials"
      description="Keys and tokens of the services this binary calls, encrypted with AES-256-GCM in the vault."
      actions={<Button variant="primary" onClick={() => setEditing("")}><Plus aria-hidden /> New credential</Button>}
    >
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data ? (
        <Skeleton className="h-40" />
      ) : data.length === 0 ? (
        <EmptyState icon={Lock} title="The vault is empty" description="Save the API keys the tools need. Agents never see the values." action={<Button variant="primary" onClick={() => setEditing("")}><Plus aria-hidden /> New credential</Button>} />
      ) : (
        <Card className="divide-y divide-border px-5">
          {data.map((cred) => (
            <div key={cred.name} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="flex min-w-0 flex-col">
                <code className="truncate font-mono text-code font-medium">{cred.name}</code>
                <span className="font-mono text-meta text-muted-foreground">{cred.masked || "unreadable"}</span>
              </span>
              <span className="flex gap-2">
                <Button size="sm" onClick={() => setEditing(cred.name)}>Replace</Button>
                <Button size="sm" variant="destructive-outline" onClick={() => setRemoving(cred)}>
                  <Trash2 aria-hidden /> Remove
                </Button>
              </span>
            </div>
          ))}
        </Card>
      )}
      {editing !== null ? <SetDialog initialName={editing} onClose={() => setEditing(null)} onSaved={reload} /> : null}
      <Dialog open={removing !== null} onOpenChange={(v) => !v && setRemoving(null)}>
        {removing ? (
          <DialogContent
            title={`Remove ${removing.name}?`}
            description="Tools that use it fail until it is saved again."
            footer={<><Button onClick={() => setRemoving(null)}>Cancel</Button><Button variant="destructive" loading={busy} onClick={remove}>Remove</Button></>}
          >
            {null}
          </DialogContent>
        ) : null}
      </Dialog>
    </Page>
  );
}

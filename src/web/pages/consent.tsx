/**
 * OAuth consent (spec 1.0.0-web-mode). An app such as ChatGPT or claude.ai
 * asked for access to `/mcp`; the person sees who asks, where the browser
 * goes back to and which permissions, unticks what they do not want and
 * allows or denies. The answer redirects the browser to the app.
 */
import { useEffect, useState } from "react";
import { ArrowLeftRight, ShieldCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { ErrorBanner } from "../components/app/page";
import { api, ApiError, type AboutResponse, type Scope } from "../lib/api";
import { AuthFrame } from "./auth-frame";

const SCOPE_TEXT: Record<Scope, { title: string; detail: string }> = {
  read: { title: "Read", detail: "List the tools and call the ones that only read." },
  write: { title: "Change data", detail: "Call tools that create, change or delete." },
  admin: { title: "Administer", detail: "Manage users, tokens and settings." },
};

type Request = Awaited<ReturnType<typeof api.consentRequest>>;

/** Consent screen. */
export function ConsentPage({ about }: { about: AboutResponse | null }) {
  const id = new URLSearchParams(location.search).get("request_id") ?? "";
  const [request, setRequest] = useState<Request | null>(null);
  const [chosen, setChosen] = useState<Scope[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);

  useEffect(() => {
    api.consentRequest(id).then((r) => {
      setRequest(r);
      setChosen(r.scopes);
    }).catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [id]);

  const answer = async (approve: boolean) => {
    setBusy(approve ? "allow" : "deny");
    try {
      const { redirect } = await api.consent(id, approve, chosen);
      location.assign(redirect);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setBusy(null);
    }
  };

  return (
    <AuthFrame about={about} title={request ? `Allow ${request.clientName}?` : "Connect an app"} description={request ? `${request.clientName} wants to use the tools of ${about?.title ?? "this server"} through MCP.` : "Loading the request…"}>
      {error ? <ErrorBanner message={error} /> : null}
      {request ? (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-2 rounded-md bg-muted/70 px-3 py-2 text-meta text-muted-foreground">
            <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
            <span>
              Returns to <strong className="font-medium text-foreground">{request.redirectHost}</strong>
              {request.registration === "cimd" ? " · identity checked by its metadata document" : ""}
            </span>
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-label font-semibold uppercase tracking-wide text-muted-foreground">Permissions</legend>
            {request.scopes.map((scope) => (
              <label key={scope} className="flex items-start justify-between gap-4 rounded-md border border-border px-3 py-2.5">
                <span className="flex flex-col">
                  <span className="text-body font-medium">{SCOPE_TEXT[scope].title}</span>
                  <span className="text-meta text-muted-foreground">{SCOPE_TEXT[scope].detail}</span>
                </span>
                <Switch
                  checked={chosen.includes(scope)}
                  onCheckedChange={(on) => setChosen((list) => (on ? [...new Set([...list, scope])] : list.filter((s) => s !== scope)))}
                  aria-label={SCOPE_TEXT[scope].title}
                />
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => answer(false)} loading={busy === "deny"} disabled={busy !== null}>
              Deny
            </Button>
            <Button variant="primary" onClick={() => answer(true)} loading={busy === "allow"} disabled={busy !== null || chosen.length === 0}>
              <ShieldCheck aria-hidden /> Allow
            </Button>
          </div>
        </div>
      ) : null}
    </AuthFrame>
  );
}

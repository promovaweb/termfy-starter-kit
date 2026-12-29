/**
 * Connected apps (spec 1.0.0-web-mode): OAuth clients such as ChatGPT and
 * claude.ai, with their permissions and last use. Disconnecting revokes
 * every token of the app; it must sign in again to come back.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { AppWindow, Unplug } from "lucide-react";
import { Badge, Card } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent } from "../components/ui/dialog";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { ErrorBanner, Page, StateDot, useLoad, when } from "../components/app/page";
import { toast } from "../components/app/toast";
import { api, type OAuthClientInfo } from "../lib/api";
import { listItem, listParent } from "../lib/motion";
import { Link } from "../lib/router";

/** Connected apps page. */
export function AppsPage() {
  const { data, error, reload } = useLoad(api.oauthClients);
  const [target, setTarget] = useState<OAuthClientInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const disconnect = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await api.revokeOAuthClient(target.clientId);
      toast(`${target.name} disconnected`, "ok");
      setTarget(null);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="Connected apps" description="Apps that signed in through OAuth to use the tools over MCP.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data ? (
        <Skeleton className="h-40" />
      ) : data.length === 0 ? (
        <EmptyState
          icon={AppWindow}
          title="No app connected yet"
          description="Add the MCP URL as a connector in ChatGPT or claude.ai; after you allow it, the app shows up here."
          action={<Button asChild variant="primary"><Link href="/">See how to connect</Link></Button>}
        />
      ) : (
        <motion.ul variants={listParent} initial="hidden" animate="show" className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {data.map((client) => (
            <motion.li key={client.clientId} variants={listItem}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-section font-semibold">{client.name}</span>
                    <span className="truncate font-mono text-meta text-muted-foreground" title={client.clientId}>{client.clientId}</span>
                  </span>
                  <StateDot tone={client.connected ? "ok" : "off"} label={client.connected ? "connected" : "not connected"} />
                </div>
                <div className="flex flex-wrap gap-1">
                  {client.scopes.length ? client.scopes.map((s) => <Badge key={s} tone="outline">{s}</Badge>) : <span className="text-meta text-muted-foreground">no permission granted</span>}
                  <Badge tone="neutral">{client.registration === "cimd" ? "metadata document" : "registered"}</Badge>
                </div>
                <p className="flex-1 text-meta text-muted-foreground">Last used {when(client.lastUsedAt)}</p>
                <div>
                  <Button size="sm" variant="destructive-outline" onClick={() => setTarget(client)}>
                    <Unplug aria-hidden /> Disconnect
                  </Button>
                </div>
              </Card>
            </motion.li>
          ))}
        </motion.ul>
      )}
      <Dialog open={target !== null} onOpenChange={(v) => !v && setTarget(null)}>
        {target ? (
          <DialogContent
            title={`Disconnect ${target.name}?`}
            description="Its tokens stop working now. To use the tools again it must sign in and be allowed again."
            footer={<><Button onClick={() => setTarget(null)}>Cancel</Button><Button variant="destructive" loading={busy} onClick={disconnect}>Disconnect</Button></>}
          >
            {null}
          </DialogContent>
        ) : null}
      </Dialog>
    </Page>
  );
}

/**
 * Overview (spec 1.0.0-web-mode): the server at a glance. Counts with
 * motion, the Connect block (MCP URL, ChatGPT and claude.ai steps, token
 * configuration for agents in the terminal) and the doctor checks.
 */
import { motion } from "motion/react";
import { AppWindow, KeyRound, RotateCw, LockKeyhole, Wrench } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/badge";
import { Skeleton } from "../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { CopyField, ErrorBanner, Page, StateDot, useLoad, when } from "../components/app/page";
import { api, type OverviewResponse } from "../lib/api";
import { listItem, listParent } from "../lib/motion";
import { Link } from "../lib/router";

function Metric({ icon: Icon, label, value, href, hint }: { icon: typeof Wrench; label: string; value: number; href: string; hint: string }) {
  return (
    <motion.div variants={listItem}>
      <Link href={href} className="group flex h-full flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-raised transition-[border-color,transform] duration-(--dur-short) hover:-translate-y-0.5 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-ring">
        <span className="flex items-center justify-between text-meta text-muted-foreground">
          {label}
          <Icon className="size-4 transition-colors group-hover:text-accent-foreground" aria-hidden />
        </span>
        <span className="text-figure font-semibold tabular-nums">{value}</span>
        <span className="text-meta text-muted-foreground">{hint}</span>
      </Link>
    </motion.div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-meta font-semibold text-accent-foreground">{n}</span>
      <span className="text-body text-pretty">{children}</span>
    </li>
  );
}

function Connect({ data }: { data: OverviewResponse }) {
  const https = data.server.publicUrl.startsWith("https://");
  const bin = data.about.bin;
  const claudeCode = `claude mcp add --transport http ${bin} ${data.server.mcpUrl} --header "Authorization: Bearer <token>"`;
  const json = JSON.stringify({ mcpServers: { [bin]: { type: "http", url: data.server.mcpUrl, headers: { Authorization: "Bearer <token>" } } } }, null, 2);
  return (
    <Card className="flex min-w-0 flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-section font-semibold">Connect</h2>
        <p className="text-body text-muted-foreground">Every tool of this binary is served over MCP at this address.</p>
      </div>
      <CopyField label="MCP URL" value={data.server.mcpUrl} />
      <Tabs defaultValue="apps">
        <TabsList className="overflow-x-auto">
          <TabsTrigger value="apps">ChatGPT and claude.ai</TabsTrigger>
          <TabsTrigger value="agents">Agents in the terminal</TabsTrigger>
        </TabsList>
        <TabsContent value="apps" className="pt-4">
          {!https ? (
            <p className="mb-3 rounded-md bg-warning-soft px-3 py-2 text-meta text-warning-foreground">
              These apps reach the server over the internet with HTTPS. Put it behind a tunnel or proxy and set the{" "}
              <Link href="/settings#public-address" className="font-medium underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring">
                Public address
              </Link>{" "}
              in Settings (or run <code className="font-mono">{bin} config set server.public_url https://…</code>).
            </p>
          ) : null}
          <ol className="flex flex-col gap-2.5">
            <Step n={1}>Open the connectors settings of the app and add a custom MCP connector.</Step>
            <Step n={2}>Paste the MCP URL above. No key is needed: the app discovers the sign-in by itself.</Step>
            <Step n={3}>The browser opens this server: sign in and choose what the app may do.</Step>
          </ol>
        </TabsContent>
        <TabsContent value="agents" className="flex flex-col gap-3 pt-4">
          <p className="text-body text-muted-foreground">
            Create a token in <Link href="/tokens" className="text-accent-foreground underline-offset-4 hover:underline">API tokens</Link> and use it in the client. On this machine the stdio server needs no token: <code className="font-mono text-code">{bin} mcp</code>.
          </p>
          <CopyField label="Claude Code command" value={claudeCode} />
          <pre className="overflow-x-auto rounded-md border border-border bg-muted/60 p-3 font-mono text-code">{json}</pre>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

/** Overview page. */
export function OverviewPage() {
  const { data, error, loading, reload } = useLoad(api.overview);
  return (
    <Page
      title="Overview"
      description={data ? data.about.description : "The server, its access and its health."}
      actions={
        <Button size="sm" onClick={reload} loading={loading && Boolean(data)}>
          <RotateCw aria-hidden /> Reload
        </Button>
      }
    >
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <>
          <motion.div variants={listParent} initial="hidden" animate="show" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric icon={Wrench} label="Tools" value={data.counts.tools} href="/tools" hint={`${data.counts.resources} resources · ${data.counts.prompts} prompts`} />
            <Metric icon={KeyRound} label="API tokens" value={data.auth.apiTokens} href="/tokens" hint="for agents and automations" />
            <Metric icon={AppWindow} label="Connected apps" value={data.auth.connectedClients} href="/apps" hint={`${data.auth.oauthClients} registered`} />
            <Metric icon={LockKeyhole} label="Credentials" value={data.counts.credentials} href="/credentials" hint="encrypted in the vault" />
          </motion.div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Connect data={data} />
            <Card className="flex min-w-0 flex-col gap-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-section font-semibold">Health</h2>
                <StateDot tone={data.doctor.ok ? "ok" : "fail"} label={data.doctor.ok ? "All checks pass" : "Needs attention"} />
              </div>
              <ul className="flex flex-col divide-y divide-border">
                {data.doctor.checks.map((check) => (
                  <li key={check.name} className="flex items-center justify-between gap-3 py-2">
                    <span className="flex flex-col">
                      <span className="text-body font-medium">{check.name}</span>
                      <span className="text-meta text-muted-foreground">{check.detail}</span>
                    </span>
                    <StateDot tone={check.status} label={check.status === "ok" ? "ok" : check.status === "warn" ? "warning" : "failed"} />
                  </li>
                ))}
              </ul>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border pt-3 text-meta">
                <dt className="text-muted-foreground">Listening</dt>
                <dd className="font-mono">{data.server.host}:{data.server.port}</dd>
                <dt className="text-muted-foreground">Started</dt>
                <dd>{when(data.server.startedAt)}</dd>
                <dt className="text-muted-foreground">Version</dt>
                <dd>{data.about.version}</dd>
              </dl>
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}

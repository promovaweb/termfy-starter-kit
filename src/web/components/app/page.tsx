/**
 * Shared building blocks of the pages (spec 1.0.0-web-mode): the page
 * header, the `useLoad` hook with loading, error and reload states, the
 * error banner, the copy field and the state dot (symbol, color and word).
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Check, CircleAlert, Copy, RotateCw } from "lucide-react";
import { Button } from "../ui/button";
import { routeTransition } from "../../lib/motion";
import { cn } from "../../lib/utils";
import { toast } from "./toast";

/** Title, one-line purpose and actions of a page, with the route entrance. */
export function Page({ title, description, actions, children }: { title: string; description: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <motion.div {...routeTransition} className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-3xl flex-col gap-1">
          <h1 className="text-page font-semibold">{title}</h1>
          <p className="text-body text-muted-foreground text-pretty">{description}</p>
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </header>
      {children}
    </motion.div>
  );
}

/** Loads data once and on demand; keeps the last data while reloading. */
export function useLoad<T>(load: () => Promise<T>): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, []);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    run()
      .then((value) => alive && (setData(value), setError(null)))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [run, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1) };
}

/** Error with a retry action. */
export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-body text-danger-foreground">
      <CircleAlert className="size-4 shrink-0" aria-hidden />
      <p className="flex-1">{message}</p>
      {onRetry ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RotateCw aria-hidden /> Try again
        </Button>
      ) : null}
    </div>
  );
}

/** Read-only value with a copy button. `secret` hides it after the first view. */
export function CopyField({ value, label, mono = true }: { value: string; label: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast(`${label} copied`, "ok");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast("The browser refused the clipboard. Select the text and copy it.", "error");
    }
  };
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-muted/60 py-1 pr-1 pl-3">
      <span className={cn("min-w-0 flex-1 truncate text-body select-all", mono && "font-mono text-code")} title={value}>
        {value}
      </span>
      <Button size="sm" variant="ghost" onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
      </Button>
    </div>
  );
}

/** State with symbol, color and word. */
export function StateDot({ tone, label }: { tone: "ok" | "warn" | "fail" | "off"; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-meta font-medium">
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-full",
          tone === "ok" && "bg-success",
          tone === "warn" && "bg-warning",
          tone === "fail" && "bg-danger",
          tone === "off" && "bg-muted-foreground/50",
        )}
      />
      <span className={cn(tone === "ok" && "text-success-foreground", tone === "warn" && "text-warning-foreground", tone === "fail" && "text-danger-foreground", tone === "off" && "text-muted-foreground")}>{label}</span>
    </span>
  );
}

/** Formats an ISO date for lists ("never" when empty). */
export function when(iso: string | null | undefined): string {
  if (!iso) return "never";
  const date = new Date(iso);
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

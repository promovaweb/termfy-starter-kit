/**
 * Neutral badge, keyboard key and card of the web interface. Status and
 * HTTP method badges live in components/app.
 */
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/** Small neutral label for tags and counts. */
export function Badge({ className, tone = "neutral", ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "outline" }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-sm px-1.5 text-label font-medium",
        tone === "neutral" && "bg-muted text-muted-foreground",
        tone === "accent" && "bg-accent text-accent-foreground",
        tone === "outline" && "border border-border text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** Keyboard shortcut chip. */
export function Kbd({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-border bg-muted px-1 font-mono text-label text-muted-foreground", className)} {...props} />;
}

/** Surface card: one border, one radius, no nesting of cards. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-border bg-card text-card-foreground shadow-raised", className)} {...props} />;
}

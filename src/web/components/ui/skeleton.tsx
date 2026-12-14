/**
 * Skeleton and empty state of the web interface: the loading shape of a
 * region and what belongs there when it has no data, with one action.
 */
import type { LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Shimmering placeholder; static under reduced motion. */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("shimmer rounded-md bg-muted", className)} {...props} />;
}

/** Empty region: icon, what belongs here, and the action that fills it. */
export function EmptyState({ icon: Icon, title, description, action, className }: { icon: LucideIcon; title: string; description: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border px-6 py-10 text-center", className)}>
      <span className="inline-flex size-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-section font-semibold">{title}</p>
        <p className="text-body text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

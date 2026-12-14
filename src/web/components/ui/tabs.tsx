/**
 * Tabs of the web interface over Radix Tabs: an underlined strip for page
 * sections and a segmented variant for view switches (Visual | JSON | Prompt).
 */
import { Tabs as T } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/utils";

/** Root of the tabs. */
export const Tabs = T.Root;

/** Tab strip; `variant="segmented"` draws a compact track. */
export function TabsList({ className, variant = "line", ...props }: ComponentPropsWithoutRef<typeof T.List> & { variant?: "line" | "segmented" }) {
  return (
    <T.List
      data-variant={variant}
      className={cn(
        "group/tabs flex items-center",
        variant === "line" ? "gap-4 border-b border-border" : "inline-flex h-9 gap-0.5 rounded-md bg-muted p-0.5",
        className,
      )}
      {...props}
    />
  );
}

/** One tab. */
export function TabsTrigger({ className, ...props }: ComponentPropsWithoutRef<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-body font-medium text-muted-foreground transition-colors duration-(--dur-micro) hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 [&_svg]:size-4",
        "group-data-[variant=line]/tabs:-mb-px group-data-[variant=line]/tabs:h-9 group-data-[variant=line]/tabs:border-b-2 group-data-[variant=line]/tabs:border-transparent group-data-[variant=line]/tabs:data-[state=active]:border-primary group-data-[variant=line]/tabs:data-[state=active]:text-foreground",
        "group-data-[variant=segmented]/tabs:h-8 group-data-[variant=segmented]/tabs:rounded-sm group-data-[variant=segmented]/tabs:px-3 group-data-[variant=segmented]/tabs:data-[state=active]:bg-card group-data-[variant=segmented]/tabs:data-[state=active]:text-foreground group-data-[variant=segmented]/tabs:data-[state=active]:shadow-raised",
        className,
      )}
      {...props}
    />
  );
}

/** Panel of a tab. */
export function TabsContent({ className, ...props }: ComponentPropsWithoutRef<typeof T.Content>) {
  return <T.Content className={cn("pt-4 outline-none focus-visible:outline-2 focus-visible:outline-ring", className)} {...props} />;
}

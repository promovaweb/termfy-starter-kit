/**
 * Tooltip of the web interface over Radix Tooltip. Wrap the app once in
 * `TooltipProvider` (main.tsx); `Tip` is the short form for icon buttons.
 */
import { Tooltip as T } from "radix-ui";
import type { ReactNode } from "react";

/** Provider with the app delay. */
export const TooltipProvider = T.Provider;

/** Tooltip around one trigger element. */
export function Tip({ label, children, side = "top" }: { label: ReactNode; children: ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="anim-fade z-50 rounded-sm bg-foreground px-2 py-1 text-label text-background shadow-overlay">
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

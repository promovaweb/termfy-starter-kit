/**
 * Dialog and sheet of the web interface over Radix Dialog. Both trap focus
 * and return it to the trigger on close (Radix). The dialog pops in with a
 * 4 px lift; the sheet slides from the side; under reduced motion both
 * only fade (app.css).
 */
import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Root, trigger and close of dialogs and sheets. */
export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

function Overlay() {
  return <D.Overlay className="anim-fade fixed inset-0 z-40 bg-overlay" />;
}

function CloseButton() {
  return (
    <D.Close
      aria-label="Close"
      className="absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <X className="size-4" aria-hidden />
    </D.Close>
  );
}

/** Centered dialog with title, optional description and footer. */
export function DialogContent({ title, description, children, footer, className, ...props }: Omit<ComponentPropsWithoutRef<typeof D.Content>, "title"> & { title: ReactNode; description?: ReactNode; footer?: ReactNode }) {
  return (
    <D.Portal>
      <Overlay />
      <D.Content
        className={cn(
          "anim-pop fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-popover p-5 text-popover-foreground shadow-overlay outline-none",
          className,
        )}
        {...props}
      >
        <div className="flex flex-col gap-1 pr-8">
          <D.Title className="text-section font-semibold">{title}</D.Title>
          {description ? <D.Description className="text-body text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</D.Description>}
        </div>
        {children}
        {footer ? <div className="flex flex-wrap justify-end gap-2 pt-1">{footer}</div> : null}
        <CloseButton />
      </D.Content>
    </D.Portal>
  );
}

/** Side panel; `side` picks the edge. Used for details and the mobile nav. */
export function SheetContent({ title, description, side = "right", children, className, ...props }: Omit<ComponentPropsWithoutRef<typeof D.Content>, "title"> & { title: ReactNode; description?: ReactNode; side?: "left" | "right" }) {
  return (
    <D.Portal>
      <Overlay />
      <D.Content
        className={cn(
          "fixed inset-y-0 z-50 flex w-[min(24rem,calc(100%-3rem))] flex-col gap-4 border-border bg-popover p-5 text-popover-foreground shadow-overlay outline-none",
          side === "right" ? "anim-sheet-right right-0 border-l" : "anim-sheet-left left-0 border-r",
          className,
        )}
        {...props}
      >
        <div className="flex flex-col gap-1 pr-8">
          <D.Title className="text-section font-semibold">{title}</D.Title>
          {description ? <D.Description className="text-body text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{typeof title === "string" ? title : "Painel"}</D.Description>}
        </div>
        {children}
        <CloseButton />
      </D.Content>
    </D.Portal>
  );
}

/**
 * Toasts of the web app (spec 1.0.0-web-mode): `toast(message, tone)` from
 * anywhere; the host stacks them at the bottom right, announces them to
 * screen readers and removes each after a few seconds.
 */
import { useEffect, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { cn } from "../../lib/utils";

type Tone = "info" | "ok" | "error";
interface Item {
  id: number;
  message: string;
  tone: Tone;
}

let items: Item[] = [];
let next = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a toast. */
export function toast(message: string, tone: Tone = "info"): void {
  items = [...items, { id: next++, message, tone }].slice(-4);
  emit();
}

function dismiss(id: number): void {
  items = items.filter((item) => item.id !== id);
  emit();
}

function ToastItem({ item }: { item: Item }) {
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), item.tone === "error" ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [item]);
  const Icon = item.tone === "ok" ? CircleCheck : item.tone === "error" ? CircleAlert : Info;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.18 }}
      role={item.tone === "error" ? "alert" : "status"}
      className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-border bg-popover px-3.5 py-3 text-body text-popover-foreground shadow-overlay"
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", item.tone === "ok" && "text-success-foreground", item.tone === "error" && "text-danger-foreground", item.tone === "info" && "text-muted-foreground")} aria-hidden />
      <p className="flex-1 text-pretty">{item.message}</p>
      <button type="button" aria-label="Dismiss" onClick={() => dismiss(item.id)} className="rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <X className="size-4" aria-hidden />
      </button>
    </motion.div>
  );
}

/** Host of the toasts; mounted once in main.tsx. */
export function ToastHost() {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
    () => items,
  );
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-2">
      <AnimatePresence initial={false}>
        {current.map((item) => (
          <ToastItem key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>
  );
}

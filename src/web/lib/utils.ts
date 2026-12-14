/**
 * Small helpers shared by the web interface: class name merging that knows
 * the app type scale, and pt-BR formatters for numbers, dates and sizes.
 */
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** tailwind-merge aware of the custom type scale declared in app.css. */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["label", "meta", "body", "section", "title", "page"] } },
});

/** Merges conditional class names and resolves Tailwind conflicts. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Formats an integer in pt-BR (12.480). */
export function formatNumber(n: number): string {
  return n.toLocaleString("pt-BR");
}

/** Formats a date as "3 de dez. de 2026". */
export function formatDate(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}

/** Human size in pt-BR (1,2 kB). */
export function formatBytes(n: number): string {
  const units = ["B", "kB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: i > 0 && v < 10 ? 1 : 0 })} ${units[i]}`;
}

/** Plural helper for pt-BR counters: plural(1, "tool", "tools") → "1 tool". */
export function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

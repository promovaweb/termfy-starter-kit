/**
 * Theme of the web app (spec 1.0.0-web-mode). The choice (`system`,
 * `light` or `dark`) is saved in localStorage and applied as the
 * `data-theme` attribute on <html>; `index.html` resolves it before the
 * first paint. React reads it through `useSyncExternalStore`, so the kit
 * needs no state library.
 */
import { useSyncExternalStore } from "react";

/** Theme the person picked. */
export type ThemeChoice = "system" | "light" | "dark";
/** Theme actually painted. */
export type ThemeMode = "light" | "dark";

/** localStorage key of the choice; `index.html` reads the same key. */
export const THEME_STORAGE_KEY = "termfy.theme";

const listeners = new Set<() => void>();

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

let choice: ThemeChoice = typeof window === "undefined" ? "system" : readChoice();

/** Resolves a choice against the system preference. */
export function resolveTheme(value: ThemeChoice): ThemeMode {
  if (value !== "system") return value;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Paints a theme on <html>. */
export function applyTheme(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
}

/** Saves and applies a choice. */
export function setTheme(value: ThemeChoice): void {
  choice = value;
  try {
    if (value === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, value);
  } catch {
    // Private windows may refuse storage; the theme still applies.
  }
  applyTheme(resolveTheme(value));
  for (const listener of listeners) listener();
}

/** Current choice and setter, for React components. */
export function useTheme(): { choice: ThemeChoice; mode: ThemeMode; setTheme: typeof setTheme } {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => choice,
    () => "system" as ThemeChoice,
  );
  return { choice: current, mode: resolveTheme(current), setTheme };
}

/** Follows system changes while the choice is `system`. Returns the cleanup. */
export function watchSystemTheme(): () => void {
  const media = matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (choice === "system") {
      applyTheme(resolveTheme("system"));
      for (const listener of listeners) listener();
    }
  };
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

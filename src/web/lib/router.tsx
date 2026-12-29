/**
 * Minimal client router of the web app (spec 1.0.0-web-mode): the path
 * lives in `location`, `navigate` pushes history and every `useRoute`
 * reader re-renders. The server answers `index.html` for client routes.
 */
import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") window.addEventListener("popstate", notify);

/** Path to open after login: only a path of this app, never another host. */
export function safeNext(next: string | null): string {
  if (!next) return "/";
  try {
    const url = new URL(next, "http://app.local");
    return url.origin === "http://app.local" && next.startsWith("/") ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}

/** Goes to a path inside the app. */
export function navigate(to: string, replace = false): void {
  if (replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  const hashIndex = to.indexOf("#");
  if (hashIndex !== -1) {
    const id = to.slice(hashIndex + 1);
    requestAnimationFrame(() => {
      const target = id ? document.getElementById(id) : null;
      if (target) target.scrollIntoView({ behavior: "auto", block: "start" });
      else window.scrollTo(0, 0);
    });
  } else {
    window.scrollTo(0, 0);
  }
  notify();
}

/** Current path and query. */
export function useRoute(): { path: string; query: URLSearchParams } {
  const href = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => location.pathname + location.search,
    () => "/",
  );
  const url = new URL(href, "http://local");
  return { path: url.pathname.replace(/\/+$/, "") || "/", query: url.searchParams };
}

/** Link that navigates without reloading; modified clicks keep the browser default. */
export function Link({ href, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  };
  return <a href={href} onClick={handle} {...props} />;
}

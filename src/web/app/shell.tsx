/**
 * Shell of the signed-in app (spec 1.0.0-web-mode): a fluid layout with no
 * maximum width, a sidebar with the destinations (a drawer below 64rem) and
 * a top bar with the theme switch and the account menu.
 */
import { useState, type ReactNode } from "react";
import { AppWindow, BookOpen, Gauge, KeyRound, LogOut, Menu, Monitor, Moon, Settings2, Sun, LockKeyhole, Wrench } from "lucide-react";
import { Button } from "../components/ui/button";
import { Dialog, SheetContent } from "../components/ui/dialog";
import { Link, navigate, useRoute } from "../lib/router";
import { useTheme, type ThemeChoice } from "../lib/theme";
import { api, type AboutResponse } from "../lib/api";
import { cn } from "../lib/utils";

/** Destinations of the sidebar, in order. */
export const NAV = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/tools", label: "Tools", icon: Wrench },
  { href: "/tokens", label: "API tokens", icon: KeyRound },
  { href: "/apps", label: "Connected apps", icon: AppWindow },
  { href: "/settings", label: "Settings", icon: Settings2 },
  { href: "/credentials", label: "Credentials", icon: LockKeyhole },
  { href: "/docs", label: "Docs", icon: BookOpen },
] as const;

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { path } = useRoute();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-body font-medium transition-colors duration-(--dur-micro) focus-visible:outline-2 focus-visible:outline-ring",
              active ? "bg-accent text-accent-foreground" : "text-sidebar-foreground/80 hover:bg-muted hover:text-sidebar-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand({ about }: { about: AboutResponse | null }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md px-1 py-1 focus-visible:outline-2 focus-visible:outline-ring">
      <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-primary font-mono text-meta font-semibold text-primary-foreground">
        {(about?.title ?? "·").slice(0, 2)}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-body font-semibold">{about?.title ?? ""}</span>
        <span className="text-meta text-muted-foreground">{about ? `v${about.version}` : ""}</span>
      </span>
    </Link>
  );
}

const THEMES: Array<{ value: ThemeChoice; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function ThemeSwitch() {
  const { choice, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="flex items-center gap-0.5 rounded-md border border-border bg-card p-0.5">
      {THEMES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          aria-label={label}
          title={label}
          onClick={() => setTheme(value)}
          className={cn("inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring", choice === value && "bg-muted text-foreground")}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** Layout of every signed-in page. */
export function Shell({ username, about, children }: { username: string; about: AboutResponse | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const logout = async () => {
    await api.logout().catch(() => undefined);
    window.dispatchEvent(new Event("session-expired"));
    navigate("/login", true);
  };
  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-border bg-sidebar px-3 py-4 lg:flex">
        <Brand about={about} />
        <NavList />
      </aside>
      <Dialog open={open} onOpenChange={setOpen}>
        <SheetContent side="left" title="Navigation" className="w-72">
          <div className="flex flex-col gap-6">
            <Brand about={about} />
            <NavList onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Dialog>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6">
          <Button size="icon-sm" variant="ghost" className="lg:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu aria-hidden />
          </Button>
          <div className="flex-1" />
          <ThemeSwitch />
          <span className="hidden text-meta text-muted-foreground sm:inline">{username}</span>
          <Button size="sm" variant="ghost" onClick={logout}>
            <LogOut aria-hidden /> Log out
          </Button>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

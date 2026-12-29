/**
 * Root of the web app (spec 1.0.0-web-mode). Reads the session, then picks
 * the screen: first-user setup while no user exists, login when signed
 * out, and the shell with the pages otherwise. The OAuth consent page needs
 * a session and comes back to itself after login.
 */
import { useEffect, useState } from "react";
import { api, type AboutResponse, type SessionResponse } from "../lib/api";
import { navigate, useRoute } from "../lib/router";
import { Shell } from "./shell";
import { SetupPage } from "../pages/setup";
import { LoginPage } from "../pages/login";
import { OverviewPage } from "../pages/overview";
import { ToolsPage } from "../pages/tools";
import { ConsolePage } from "../pages/console";
import { TokensPage } from "../pages/tokens";
import { AppsPage } from "../pages/apps";
import { SettingsPage } from "../pages/settings";
import { CredentialsPage } from "../pages/credentials";
import { DocsPage } from "../pages/docs";
import { ConsentPage } from "../pages/consent";
import { NotFoundPage } from "../pages/not-found";

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <span className="anim-pulse size-3 rounded-full bg-primary" aria-label="Loading" />
    </div>
  );
}

/** Root component. */
export function App() {
  const { path, query } = useRoute();
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [about, setAbout] = useState<AboutResponse | null>(null);

  const refresh = () => api.session().then(setSession).catch(() => setSession({ authenticated: false, username: null, needsSetup: false }));

  useEffect(() => {
    void refresh();
    api.about().then((a) => {
      setAbout(a);
      document.title = a.title;
    }).catch(() => undefined);
    const expired = () => void refresh();
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);

  useEffect(() => {
    if (!session) return;
    if (session.needsSetup && path !== "/setup") navigate("/setup", true);
    else if (!session.needsSetup && !session.authenticated && path !== "/login") navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, true);
    else if (session.authenticated && (path === "/login" || path === "/setup")) navigate(query.get("next") || "/", true);
  }, [session, path]);

  if (!session) return <Splash />;
  const signedIn = (s: SessionResponse) => {
    setSession(s);
    const next = query.get("next");
    // OAuth authorize is a server route: a full load continues the flow.
    if (next?.startsWith("/oauth/authorize")) location.assign(next);
    else navigate(next && next.startsWith("/") ? next : "/", true);
  };
  if (session.needsSetup) return <SetupPage about={about} onDone={signedIn} />;
  if (!session.authenticated) return <LoginPage about={about} onDone={signedIn} />;
  if (path === "/oauth/consent") return <ConsentPage about={about} />;

  const page = (() => {
    switch (path) {
      case "/":
        return <OverviewPage />;
      case "/tools":
        return <ToolsPage />;
      case "/console":
        return <ConsolePage />;
      case "/tokens":
        return <TokensPage />;
      case "/apps":
        return <AppsPage />;
      case "/settings":
        return <SettingsPage />;
      case "/credentials":
        return <CredentialsPage />;
      case "/docs":
        return <DocsPage />;
      default:
        return <NotFoundPage />;
    }
  })();
  return (
    <Shell username={session.username ?? ""} about={about}>
      {page}
    </Shell>
  );
}

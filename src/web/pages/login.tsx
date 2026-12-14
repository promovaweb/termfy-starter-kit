/**
 * Login (spec 1.0.0-web-mode). After signing in the app goes back to the
 * page that asked for it, including an OAuth authorization in progress.
 */
import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/input";
import { ErrorBanner } from "../components/app/page";
import { api, ApiError, type AboutResponse, type SessionResponse } from "../lib/api";
import { AuthFrame } from "./auth-frame";

/** Login form. */
export function LoginPage({ about, onDone }: { about: AboutResponse | null; onDone: (s: SessionResponse) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connecting = new URLSearchParams(location.search).get("next")?.startsWith("/oauth/") ?? false;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!username.trim() || !password) return setError("Type your username and password.");
    setBusy(true);
    setError(null);
    try {
      onDone(await api.login(username.trim().toLowerCase(), password));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      about={about}
      title={connecting ? "Sign in to connect" : "Sign in"}
      description={connecting ? "An app asked to use this server. Sign in, then choose what it may do." : `Use a user created here or with "${about?.bin ?? "the binary"} server user set".`}
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error ? <ErrorBanner message={error} /> : null}
        <Field label="Username" htmlFor="username">
          <Input id="username" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          Sign in
        </Button>
      </form>
    </AuthFrame>
  );
}

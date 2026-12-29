/**
 * First-user setup (spec 1.0.0-web-mode). Shown while the vault has no
 * user. The setup code printed by `<bin> serve` in the terminal proves the
 * person controls the machine; it works once. After creating the user, the
 * person can confirm the public address (prefilled with the browser origin)
 * or skip.
 */
import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/input";
import { ErrorBanner } from "../components/app/page";
import { api, ApiError, type AboutResponse, type SessionResponse } from "../lib/api";
import { AuthFrame } from "./auth-frame";

const PASSWORD_MIN = 10;

/** Setup form. */
export function SetupPage({ about, onDone }: { about: AboutResponse | null; onDone: (s: SessionResponse) => void }) {
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const [createdSession, setCreatedSession] = useState<SessionResponse | null>(null);
  const [publicUrl, setPublicUrl] = useState(() => (typeof window !== "undefined" ? window.location.origin : ""));
  const [publicUrlLocked, setPublicUrlLocked] = useState(false);
  const [lockedUrl, setLockedUrl] = useState("");

  const submitUser = async (event: FormEvent) => {
    event.preventDefault();
    const issues: Record<string, string> = {};
    if (!code.trim()) issues.code = "Type the code shown in the terminal.";
    if (!/^[a-z0-9][a-z0-9._-]{1,31}$/.test(username.trim().toLowerCase())) issues.username = "Use 2 to 32 lower-case letters, digits, dot, hyphen or underscore.";
    if (password.length < PASSWORD_MIN) issues.password = `Use at least ${PASSWORD_MIN} characters.`;
    if (repeat !== password) issues.repeat = "The passwords do not match.";
    setFields(issues);
    if (Object.keys(issues).length) return;
    setBusy(true);
    setError(null);
    try {
      const session = await api.setup(code, username.trim().toLowerCase(), password);
      const overview = await api.overview().catch(() => null);
      if (overview?.server.publicUrlLocked) {
        setPublicUrlLocked(true);
        setLockedUrl(overview.server.publicUrl);
      }
      setCreatedSession(session);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const submitAddress = async (event: FormEvent) => {
    event.preventDefault();
    if (!createdSession) return;
    if (publicUrlLocked) {
      onDone(createdSession);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.setConfig("server.public_url", publicUrl);
      onDone(createdSession);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (createdSession) {
    return (
      <AuthFrame
        about={about}
        title="Confirm public address"
        description="The address ChatGPT, claude.ai and generated links use to reach this server. You can change it later in Settings."
      >
        <form onSubmit={submitAddress} className="flex flex-col gap-4" noValidate>
          {error ? <ErrorBanner message={error} /> : null}
          {publicUrlLocked ? (
            <>
              <Field label="Public address" htmlFor="public-url" description="Set by the --public-url flag for this run.">
                <Input id="public-url" value={lockedUrl} readOnly disabled className="font-mono text-code" />
              </Field>
              <Button type="submit" variant="primary" size="lg">
                Continue
              </Button>
            </>
          ) : (
            <>
              <Field
                label="Public address"
                htmlFor="public-url"
                description={
                  publicUrl.trim() && !publicUrl.trim().startsWith("https://")
                    ? "Not using HTTPS. ChatGPT and claude.ai require HTTPS behind a tunnel or reverse proxy."
                    : "Prefilled with the address open in this browser."
                }
              >
                <Input
                  id="public-url"
                  autoFocus
                  value={publicUrl}
                  onChange={(e) => {
                    setPublicUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="https://tools.example.com"
                  className="font-mono text-code"
                />
              </Field>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" variant="primary" size="lg" loading={busy} className="flex-1">
                  Save and continue
                </Button>
                <Button type="button" variant="secondary" size="lg" disabled={busy} onClick={() => onDone(createdSession)}>
                  Skip
                </Button>
              </div>
            </>
          )}
        </form>
      </AuthFrame>
    );
  }

  const bin = about?.bin ?? "the binary";
  return (
    <AuthFrame about={about} title="Create the first user" description={`This server has no user yet. The setup code is printed by "${bin} serve" in the terminal where the server runs.`}>
      <form onSubmit={submitUser} className="flex flex-col gap-4" noValidate>
        {error ? <ErrorBanner message={error} /> : null}
        <Field label="Setup code" htmlFor="code" error={fields.code} description="Ten letters and digits; it works once.">
          <Input id="code" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono tracking-widest uppercase" />
        </Field>
        <Field label="Username" htmlFor="username" error={fields.username}>
          <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password" error={fields.password} description={`At least ${PASSWORD_MIN} characters. A phrase works well.`}>
          <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Repeat the password" htmlFor="repeat" error={fields.repeat}>
          <Input id="repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          Create user and sign in
        </Button>
      </form>
    </AuthFrame>
  );
}

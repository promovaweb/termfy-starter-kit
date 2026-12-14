/**
 * First-user setup (spec 1.0.0-web-mode). Shown while the vault has no
 * user. The setup code printed by `<bin> serve` in the terminal proves the
 * person controls the machine; it works once.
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

  const submit = async (event: FormEvent) => {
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
      onDone(await api.setup(code, username.trim().toLowerCase(), password));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const bin = about?.bin ?? "the binary";
  return (
    <AuthFrame about={about} title="Create the first user" description={`This server has no user yet. The setup code is printed by "${bin} serve" in the terminal where the server runs.`}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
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

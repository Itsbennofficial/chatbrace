"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { GoogleButton } from "./google-button";

export function LoginForm({ google }: { google: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsVerify(false);
    setBusy(true);

    const res = await authClient.signIn.email({ email, password });

    setBusy(false);
    if (res.error) {
      // Better Auth reports unverified email as its own status. Saying so
      // is not an information leak — they just tried to sign in with the
      // right password and need to know why it did not work.
      if (res.error.status === 403) {
        setNeedsVerify(true);
        return;
      }
      setError("That email and password don't match an account.");
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <form className="auth__fields" onSubmit={submit} noValidate>
      {google && <GoogleButton label="Continue with Google" next={next} />}
      {google && <div className="auth__or"><span>or</span></div>}

      <label className="field">
        <span className="field__l">Work email</span>
        <input
          className="field__i" type="email" name="email" autoComplete="email"
          placeholder="ada@company.com" required
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field__l">Password</span>
        <input
          className="field__i" type="password" name="password" autoComplete="current-password"
          placeholder="Your password" required
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      {error && <p className="small" style={{ color: "var(--bad, #f87171)" }}>{error}</p>}
      {needsVerify && (
        <p className="small muted">
          Confirm your email first — check your inbox.{" "}
          <button
            type="button" className="linky"
            onClick={() => authClient.sendVerificationEmail({ email, callbackURL: next })}
          >
            Send it again
          </button>
        </p>
      )}

      <button className="btn btn--lg auth__submit" type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Log in"}
      </button>

      <p className="small muted" style={{ textAlign: "center" }}>
        <a href="/forgot-password" style={{ color: "var(--accent)" }}>Forgot your password?</a>
      </p>
    </form>
  );
}

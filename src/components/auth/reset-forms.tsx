"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (sent) {
    return (
      <p className="small auth__fields">
        If there&apos;s an account on {email}, a reset link is on its way. The
        link is good for an hour.
      </p>
    );
  }

  return (
    <form
      className="auth__fields"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
        setBusy(false);
        // Always the same answer, sent or not: whether an address has an
        // account here is not something a stranger gets to enumerate.
        setSent(true);
      }}
      noValidate
    >
      <label className="field">
        <span className="field__l">Work email</span>
        <input
          className="field__i" type="email" autoComplete="email"
          placeholder="ada@company.com" required
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <button className="btn btn--lg auth__submit" type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}

export function ResetForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!token) {
    return (
      <p className="small auth__fields">
        That link is missing its token. Ask for{" "}
        <a href="/forgot-password" style={{ color: "var(--accent)" }}>a fresh one</a>.
      </p>
    );
  }

  return (
    <form
      className="auth__fields"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (password.length < 12) {
          setError("Passwords need at least 12 characters.");
          return;
        }
        setBusy(true);
        const res = await authClient.resetPassword({ newPassword: password, token });
        setBusy(false);
        if (res.error) {
          setError("That link has expired. Ask for a fresh one.");
          return;
        }
        router.push("/login");
      }}
      noValidate
    >
      <label className="field">
        <span className="field__l">New password</span>
        <input
          className="field__i" type="password" autoComplete="new-password"
          placeholder="At least 12 characters" required minLength={12}
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p className="small" style={{ color: "var(--bad, #f87171)" }}>{error}</p>}
      <button className="btn btn--lg auth__submit" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}

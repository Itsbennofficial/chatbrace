"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { GoogleButton } from "./google-button";
import { PLANS, SELF_SERVE, usd, type Tier } from "@/lib/plans";

export function SignupForm({ google }: { google: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const wanted = params.get("plan");
  const initial: Tier = SELF_SERVE.includes(wanted as Tier) ? (wanted as Tier) : "trial";

  const [plan, setPlan] = useState<Tier>(initial);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [company, setCompany] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 12) {
      setError("Passwords need at least 12 characters.");
      return;
    }
    setBusy(true);

    const res = await authClient.signUp.email({
      email,
      password,
      name: company.trim() || email.split("@")[0] || email,
      callbackURL: "/dashboard",
      // Read by the provisioning hook. A paid choice is recorded, not
      // charged — checkout does not exist yet, and silently putting
      // someone on the trial after they picked Growth is worse than
      // telling them the setup is unfinished.
      fetchOptions: { body: { company: company.trim(), plan } },
    });

    setBusy(false);
    if (res.error) {
      setError(
        res.error.status === 422
          ? "There's already an account on that email. Try logging in."
          : "We couldn't create that account. Check the details and try again."
      );
      return;
    }
    setSent(true);
    router.refresh();
  }

  if (sent) {
    return (
      <div className="auth__fields">
        <p className="small">
          Check <strong>{email}</strong> for a confirmation link. Open it and your
          widget key and API access appear in the dashboard.
        </p>
        <p className="small muted">
          Nothing arrived?{" "}
          <button
            type="button" className="linky"
            onClick={() => authClient.sendVerificationEmail({ email, callbackURL: "/dashboard" })}
          >
            Send it again
          </button>
        </p>
      </div>
    );
  }

  return (
    <form className="auth__fields" onSubmit={submit} noValidate>
      {google && <GoogleButton label="Continue with Google" next="/dashboard" />}
      {google && <div className="auth__or"><span>or</span></div>}

      <fieldset className="plans">
        <legend className="field__l">Choose a plan</legend>
        {SELF_SERVE.map((t) => {
          const p = PLANS[t];
          return (
            <label className="plan" key={t}>
              <input
                type="radio" name="plan" value={t}
                checked={plan === t} onChange={() => setPlan(t)}
              />
              <span className="plan__box">
                <span className="plan__n">{p.name}</span>
                <span className="plan__q">
                  {p.messageQuota.toLocaleString()}{t === "trial" ? " messages" : " / mo"}
                </span>
                <span className="plan__p">{p.monthly === 0 ? "$0" : usd(p.monthly!)}</span>
              </span>
            </label>
          );
        })}
        <p className="plan__q" style={{ marginTop: ".4rem" }}>
          Need more, or an invoice? <a href="/contact" style={{ color: "var(--accent)" }}>Talk to us</a>.
        </p>
      </fieldset>

      {plan !== "trial" && (
        <p className="small muted">
          Card payments aren&apos;t switched on yet. We&apos;ll start you on the free
          trial and keep {PLANS[plan].name} on your account so you can finish
          setting it up the moment checkout opens.
        </p>
      )}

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
          className="field__i" type="password" name="password" autoComplete="new-password"
          placeholder="At least 12 characters" required minLength={12}
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field__l">Company</span>
        <input
          className="field__i" type="text" name="company" autoComplete="organization"
          placeholder="Northwind Supply"
          value={company} onChange={(e) => setCompany(e.target.value)}
        />
      </label>

      {error && <p className="small" style={{ color: "var(--bad, #f87171)" }}>{error}</p>}

      <button className="btn btn--lg auth__submit" type="submit" disabled={busy}>
        {busy ? "Creating your account…" : "Create account"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

/**
 * Rendered only when Google is configured. An OAuth button that 500s
 * because the client id is missing looks like a broken product, and this
 * is the first screen anyone sees.
 */
export function GoogleButton({ label, next }: { label: string; next: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--light auth__oauth"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await authClient.signIn.social({ provider: "google", callbackURL: next });
        setBusy(false);
      }}
    >
      <svg className="p-ico" aria-hidden="true"><use href="#mark" /></svg>
      {busy ? "Opening Google…" : label}
    </button>
  );
}

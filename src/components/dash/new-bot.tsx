"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function NewBotButton({ atLimit, limitNote }: { atLimit: boolean; limitNote: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (atLimit) {
    return (
      <a className="btn" href="/pricing" title={limitNote}>Upgrade to add a chatbot</a>
    );
  }

  if (!open) {
    return <button className="btn" type="button" onClick={() => setOpen(true)}>New chatbot</button>;
  }

  return (
    <form
      className="d-play__form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        const res = await fetch("/api/app/chatbots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        const data = await res.json();
        setBusy(false);
        if (!res.ok) { setError(data.error ?? "Couldn't create that."); return; }
        router.push(`/dashboard/bots/${data.chatbot.id}`);
        router.refresh();
      }}
    >
      <input
        className="field__i" placeholder="Northwind Support" autoFocus required maxLength={80}
        value={name} onChange={(e) => setName(e.target.value)}
      />
      <button className="btn" type="submit" disabled={busy}>{busy ? "Creating…" : "Create"}</button>
      {error && <p className="d-err">{error}</p>}
    </form>
  );
}

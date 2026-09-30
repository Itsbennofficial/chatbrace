"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeleteConversation({ id }: { id: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!confirm) {
    return <button className="btn btn--ghost" type="button" onClick={() => setConfirm(true)}>Delete conversation</button>;
  }
  return (
    <div className="d-warn">
      <p>This permanently deletes the conversation and every message in it. It can&apos;t be undone.</p>
      <div style={{ display: "flex", gap: ".5rem", marginTop: ".75rem", flexWrap: "wrap" }}>
        <button
          className="btn" type="button" disabled={busy}
          onClick={async () => {
            setBusy(true);
            const res = await fetch(`/api/app/conversations/${id}`, { method: "DELETE" });
            if (res.ok) { router.push("/dashboard/conversations"); router.refresh(); }
            else setBusy(false);
          }}
        >
          {busy ? "Deleting…" : "Delete permanently"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={() => setConfirm(false)}>Keep it</button>
      </div>
    </div>
  );
}

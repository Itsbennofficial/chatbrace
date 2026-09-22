"use client";

import { useState } from "react";

type Source = { id: string; title: string; content: string; charCount: number };

/**
 * The counter here is a courtesy. The cap is enforced server-side on every
 * write, because the prefix size is what the cache — and the margin —
 * depend on, and a client-side limit is a suggestion.
 */
export function KnowledgeEditor({
  chatbotId, initial, used: initialUsed, cap,
}: { chatbotId: string; initial: Source[]; used: number; cap: number }) {
  const [sources, setSources] = useState(initial);
  const [used, setUsed] = useState(initialUsed);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const after = used + content.length;
  const over = after > cap;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await fetch(`/api/app/chatbots/${chatbotId}/knowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Couldn't save that."); return; }
    setSources((s) => [...s, data.source]);
    setUsed(data.used);
    setTitle("");
    setContent("");
  }

  async function remove(id: string) {
    const res = await fetch(`/api/app/knowledge/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    const gone = sources.find((s) => s.id === id);
    setSources((s) => s.filter((x) => x.id !== id));
    setUsed((n) => n - (gone?.charCount ?? 0));
  }

  return (
    <div className="d-card">
      <h2>Knowledge</h2>
      <p className="d-note" style={{ marginTop: ".5rem" }}>
        Everything here goes into every answer, in one stable block that gets
        cached between messages. That is why there is a character cap rather
        than a search index — at this size, sending all of it costs less than
        picking through it would.
      </p>

      {sources.length > 0 && (
        <div style={{ marginTop: "1rem" }}>
          {sources.map((s) => (
            <div className="d-row" key={s.id}>
              <div>
                <p className="d-row__n">{s.title}</p>
                <p className="d-row__m">{s.charCount.toLocaleString()} characters</p>
              </div>
              <div className="d-row__a">
                <button className="btn btn--ghost" type="button" onClick={() => remove(s.id)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form className="d-form" onSubmit={add} style={{ marginTop: "1.5rem" }}>
        <label className="field">
          <span className="field__l">What is this?</span>
          <input
            className="field__i" placeholder="Shipping and returns" required maxLength={120}
            value={title} onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__l">The text itself</span>
          <textarea
            className="d-ta" required
            placeholder="Paste your FAQ, policy page, product notes — whatever your customers keep asking about."
            value={content} onChange={(e) => setContent(e.target.value)}
          />
        </label>
        <p className={`d-count${over ? " d-count--over" : ""}`}>
          {after.toLocaleString()} / {cap.toLocaleString()} characters
          {over && " — over the limit for this plan"}
        </p>
        {error && <p className="d-err">{error}</p>}
        <div>
          <button className="btn" type="submit" disabled={busy || over || !content}>
            {busy ? "Saving…" : "Add to knowledge"}
          </button>
        </div>
      </form>
    </div>
  );
}

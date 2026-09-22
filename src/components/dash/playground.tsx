"use client";

import { useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; text: string };

/**
 * The activation moment: chat with the bot before installing anything.
 * Same endpoint shape as the widget, and the same quota — a playground
 * message costs exactly what a real one costs.
 */
export function Playground({ chatbotId, greeting }: { chatbotId: string; greeting: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", text: greeting }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const convId = useRef<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  function scroll() {
    requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    });
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", text }]);
    scroll();

    try {
      const res = await fetch("/api/app/playground", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatbotId, conversationId: convId.current, message: text }),
      });

      const reader = res.body?.getReader();
      if (!reader) throw new Error("no body");
      const dec = new TextDecoder();
      let buf = "";
      let started = false;

      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buf += dec.decode(chunk.value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l) continue;
          let ev: { type: string; text?: string; conversationId?: string; quotaExhausted?: boolean };
          try { ev = JSON.parse(l); } catch { continue; }
          if (ev.conversationId) convId.current = ev.conversationId;
          if (ev.type === "delta" && ev.text) {
            const d = ev.text;
            setMsgs((m) => {
              if (!started) { started = true; return [...m, { role: "assistant", text: d }]; }
              const copy = [...m];
              copy[copy.length - 1] = { role: "assistant", text: copy[copy.length - 1]!.text + d };
              return copy;
            });
            scroll();
          } else if (ev.type === "done" && !started) {
            setMsgs((m) => [...m, { role: "assistant", text: ev.text ?? "" }]);
            scroll();
          }
        }
      }
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Couldn't reach the server. Try again." }]);
    } finally {
      setBusy(false);
      scroll();
    }
  }

  return (
    <div className="d-card">
      <h2>Playground</h2>
      <p className="d-note" style={{ marginTop: ".5rem", marginBottom: "1rem" }}>
        Ask it something awkward before your customers do. These count against
        your quota, because they cost the same as real ones.
      </p>
      <div className="d-play">
        <div className="d-play__log" ref={logRef}>
          {msgs.map((m, i) => (
            <div key={i} className={`d-play__m d-play__m--${m.role === "user" ? "u" : "b"}`}>
              {m.text}
            </div>
          ))}
        </div>
        <form className="d-play__form" onSubmit={send}>
          <input
            className="field__i" placeholder="Do you ship to Germany?" maxLength={500}
            value={input} onChange={(e) => setInput(e.target.value)} disabled={busy}
          />
          <button className="btn" type="submit" disabled={busy || !input.trim()}>
            {busy ? "…" : "Send"}
          </button>
        </form>
      </div>
    </div>
  );
}

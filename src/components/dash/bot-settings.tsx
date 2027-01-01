"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Bot = {
  id: string; name: string; systemPrompt: string; fallbackMessage: string; greeting: string; suggestions: string[];
  themeSlug: string; allowedOrigins: string[]; widgetKey: string; isActive: boolean;
};

export function BotSettings({
  bot, themes,
}: { bot: Bot; themes: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [name, setName] = useState(bot.name);
  const [systemPrompt, setSystemPrompt] = useState(bot.systemPrompt);
  const [fallbackMessage, setFallback] = useState(bot.fallbackMessage);
  const [greeting, setGreeting] = useState(bot.greeting);
  const [suggestions, setSuggestions] = useState(bot.suggestions.join("\n"));
  const [themeSlug, setTheme] = useState(bot.themeSlug);
  const [origins, setOrigins] = useState(bot.allowedOrigins.join("\n"));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setSaved(false); setBusy(true);
    const res = await fetch(`/api/app/chatbots/${bot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name, systemPrompt, fallbackMessage, greeting, themeSlug,
        suggestions: suggestions.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 4),
        allowedOrigins: origins.split("\n").map((s) => s.trim()).filter(Boolean),
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Couldn't save."); return; }
    setSaved(true);
    router.refresh();
  }

  return (
    <form className="d-card d-form" onSubmit={save}>
      <h2>Settings</h2>

      <label className="field">
        <span className="field__l">Name</span>
        <input className="field__i" value={name} maxLength={80} required
          onChange={(e) => setName(e.target.value)} />
      </label>

      <label className="field">
        <span className="field__l">How it should behave</span>
        <textarea
          className="d-ta" value={systemPrompt} maxLength={4000}
          placeholder="You answer questions about Northwind Supply. Be brief. If the answer isn't in your notes, say so rather than guessing."
          onChange={(e) => setSystemPrompt(e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field__l">How it greets a visitor</span>
        <input className="field__i" value={greeting} maxLength={200}
          placeholder="Hi — ask me anything and I'll answer from what I know."
          onChange={(e) => setGreeting(e.target.value)} />
      </label>

      <label className="field">
        <span className="field__l">Suggested questions</span>
        <textarea
          className="d-ta" value={suggestions} rows={4}
          placeholder={"What does delivery cost?\nHow do I return an item?"}
          onChange={(e) => setSuggestions(e.target.value)}
        />
      </label>
      <p className="d-note">
        One per line, up to four. Visitors see them as buttons under the greeting
        and can tap one instead of typing.
      </p>

      <label className="field">
        <span className="field__l">What it says when it doesn&apos;t know</span>
        <input className="field__i" value={fallbackMessage} maxLength={400} required
          onChange={(e) => setFallback(e.target.value)} />
      </label>
      <p className="d-note">
        This exact sentence is how unanswered questions are counted, so keep it
        distinct from anything the bot might say on its own.
      </p>

      <div className="field">
        <span className="field__l">Design</span>
        <div className="d-themes">
          {themes.map((t) => (
            <label className="d-theme" key={t.slug}>
              <input
                type="radio" name="theme" value={t.slug}
                checked={themeSlug === t.slug} onChange={() => setTheme(t.slug)}
              />
              <span>{t.name}</span>
            </label>
          ))}
        </div>
        <p className="d-note" style={{ marginTop: ".5rem" }}>
          Every design works on every plan, including the trial. Only copying a
          design&apos;s source code is part of the paid plans.
        </p>
      </div>

      <label className="field">
        <span className="field__l">Allowed domains — one per line</span>
        <textarea
          className="d-ta" style={{ minHeight: "5rem" }} value={origins}
          placeholder={"https://northwind.example\nhttps://*.northwind.example"}
          onChange={(e) => setOrigins(e.target.value)}
        />
      </label>
      <p className="d-note">
        Leave this empty and the widget answers from anywhere. That is the safe
        default — your quota is the real spend limit, and a wrong entry here
        would lock you out of your own site.
      </p>

      {error && <p className="d-err">{error}</p>}
      <div style={{ display: "flex", gap: ".5rem", alignItems: "center" }}>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save settings"}
        </button>
        {saved && <span className="d-count">Saved.</span>}
      </div>
    </form>
  );
}

export function InstallPanel({ botId, widgetKey, origin }: { botId: string; widgetKey: string; origin: string }) {
  const router = useRouter();
  const [key, setKey] = useState(widgetKey);
  const [copied, setCopied] = useState(false);
  const snippet = `<script src="${origin}/widget.js" data-key="${key}" defer></script>`;

  return (
    <div className="d-card">
      <h2>Install</h2>
      <p className="d-note" style={{ marginTop: ".5rem", marginBottom: "1rem" }}>
        One line, before <code>&lt;/body&gt;</code>. The key is public by
        design — it is a scope, not a secret, and it will be visible in your
        page source. Domain rules and rate limits are what protect it.
      </p>
      <pre className="d-snip">{snippet}</pre>
      <div style={{ display: "flex", gap: ".5rem", marginTop: "1rem", flexWrap: "wrap" }}>
        <button
          className="btn" type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(snippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied" : "Copy snippet"}
        </button>
        <button
          className="btn btn--ghost" type="button"
          onClick={async () => {
            const res = await fetch(`/api/app/chatbots/${botId}/rotate-key`, { method: "POST" });
            if (!res.ok) return;
            const data = await res.json();
            setKey(data.chatbot.widgetKey);
            router.refresh();
          }}
        >
          Rotate key
        </button>
      </div>
      <p className="d-note" style={{ marginTop: ".75rem" }}>
        Rotating stops the old key immediately, so update your site in the same sitting.
      </p>
    </div>
  );
}

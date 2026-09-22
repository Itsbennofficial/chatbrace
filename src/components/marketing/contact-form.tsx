"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-lg border border-hairline bg-surface px-3.5 py-2.5 text-[14px] " +
  "text-paper placeholder:text-dimmer outline-none transition-colors duration-200 " +
  "focus:border-signal/60 focus:ring-2 focus:ring-signal/20";

const label = "block text-[12.5px] text-dim mb-1.5";

export function ContactForm() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    setError("");

    const form = new FormData(e.currentTarget);
    const payload = Object.fromEntries(form.entries());

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setState("sent");
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  if (state === "sent") {
    return (
      <div className="card p-8 text-center">
        <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-ok/15 text-ok">
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
            <path d="M3 8.5l3.5 3.5L13 4.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h2 className="mt-5 text-[17px] font-medium">Got it.</h2>
        <p className="prose-body mx-auto mt-3 text-[14px] text-dim">
          A real person reads these. You&apos;ll hear back within one working
          day — and it will be a reply, not an autoresponder.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card p-6 md:p-8">
      {/* Honeypot: real people never fill this. Off-screen rather than
          display:none, which some autofillers skip. */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-px w-px overflow-hidden">
        <label htmlFor="company_website">Company website</label>
        <input id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="name">Name</label>
          <input id="name" name="name" required maxLength={120} className={field} placeholder="Ada Okonkwo" />
        </div>
        <div>
          <label className={label} htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" required maxLength={200} className={field} placeholder="ada@company.com" />
        </div>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="company">Company</label>
          <input id="company" name="company" maxLength={160} className={field} placeholder="Northwind Supply" />
        </div>
        <div>
          <label className={label} htmlFor="volume">Rough monthly volume</label>
          <select id="volume" name="volume" className={cn(field, "cursor-pointer")} defaultValue="">
            <option value="" disabled>Select a range</option>
            <option value="under-20k">Under 20,000 messages</option>
            <option value="20k-100k">20,000 – 100,000</option>
            <option value="100k-500k">100,000 – 500,000</option>
            <option value="over-500k">Over 500,000</option>
            <option value="unsure">Not sure yet</option>
          </select>
        </div>
      </div>

      <div className="mt-5">
        <label className={label} htmlFor="message">What are you trying to do?</label>
        <textarea
          id="message" name="message" required rows={5} maxLength={4000}
          className={cn(field, "resize-y")}
          placeholder="A sentence or two about your setup, your volume, and anything your legal team will need from us."
        />
      </div>

      {state === "error" ? (
        <p role="alert" className="mt-5 rounded-lg border border-bad/30 bg-bad/10 px-3.5 py-2.5 text-[13px] text-bad">
          {error}
        </p>
      ) : null}

      <div className="mt-7 flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={state === "sending"} flip={false}>
          {state === "sending" ? "Sending…" : "Send it"}
        </Button>
        <p className="text-[12px] text-dimmer">
          No autoresponder. No sales sequence.
        </p>
      </div>
    </form>
  );
}

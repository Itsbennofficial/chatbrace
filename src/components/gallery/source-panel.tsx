import Link from "next/link";
import type { Theme } from "@/lib/themes";
import { Button } from "@/components/ui/button";
import { buildThemeSource } from "@/lib/themes/source";
import { UnlockedSource } from "./unlocked-source";

/**
 * The ONLY place plan entitlement touches the design system.
 *
 * Open designs render their source inline — it is public by intent.
 * Gated designs serialise NOTHING: the source string never enters this
 * page, so "view source" reveals nothing. Shipping it hidden behind CSS
 * would defeat the entire gate in one keystroke.
 *
 * Entitlement is resolved on CLICK, in the browser, not here.
 *
 * These pages are pre-rendered by generateStaticParams — 24 static pages
 * are the organic channel — and calling requireSession() here would read
 * headers() and turn every one of them dynamic. So the page ships the same
 * static shell to everyone and the button asks the server who you are when
 * you press it. The source still never appears in this HTML.
 */
export function SourcePanel({ theme }: { theme: Theme }) {
  if (!theme.sourceOpen) {
    return (
      <section className="hairline-t section" id="source">
        <div className="shell">
          <div className="card relative overflow-hidden p-8 md:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10"
              style={{
                background:
                  "radial-gradient(60% 100% at 50% 0%, rgba(255,165,36,0.07), transparent 70%)",
              }}
            />
            <div className="max-w-xl">
              <p className="eyebrow">Source code</p>
              <h2 className="mt-4 text-[clamp(1.4rem,2.6vw,2rem)]">
                Take {theme.name} anywhere.
              </h2>
              <p className="prose-body mt-4 text-[15px] text-dim">
                You can deploy this design through ChatBrace on any plan,
                including the free trial — that never changes. A paid plan also
                gets you the standalone HTML, CSS and JavaScript for it, to drop
                into a project of your own with or without ChatBrace behind it.
              </p>
              <UnlockedSource slug={theme.slug} name={theme.name} />
              <p className="mt-5 text-[12.5px] text-dimmer">
                Seven designs ship their source to everyone, no account needed.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const source = buildThemeSource(theme);

  return (
    <section className="hairline-t section" id="source">
      <div className="shell">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="eyebrow">Source code · MIT</p>
            <h2 className="mt-4 text-[clamp(1.4rem,2.6vw,2rem)]">
              Copy it and go.
            </h2>
            <p className="prose-body mt-4 text-[15px] text-dim">
              Self-contained: no build step, no dependency, no ChatBrace
              account. Point{" "}
              <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[12.5px]">
                send()
              </code>{" "}
              at your own endpoint, or at ours.{" "}
              <Link href="/legal/licence" className="text-signal underline-offset-4 hover:underline">
                MIT licensed
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-hairline bg-[#0a0a0c]">
          <div className="hairline-b flex items-center justify-between bg-surface px-4 py-2.5">
            <span className="font-mono text-[12px] text-dim">
              {theme.slug}-chatbox.html
            </span>
            <span className="text-[11.5px] text-dimmer">
              {(new TextEncoder().encode(source).length / 1024).toFixed(1)} kb
            </span>
          </div>
          <pre className="max-h-[520px] overflow-auto p-5 text-[12px] leading-relaxed">
            <code className="font-mono text-dim">{source}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}

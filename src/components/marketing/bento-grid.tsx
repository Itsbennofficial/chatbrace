import Link from "next/link";
import { ThemePreview } from "@/components/gallery/theme-preview";
import { themes } from "@/lib/themes";
import { cn } from "@/lib/utils";

/** Corner affordance — signals the card goes somewhere. */
function CornerArrow() {
  return (
    <span className="absolute right-4 bottom-4 grid size-8 place-items-center rounded-full border border-hairline bg-surface-2 text-[13px] text-dim transition-all duration-300 ease-[var(--ease-out-quart)] group-hover:border-signal/50 group-hover:bg-signal group-hover:text-[#1a0f00]">
      ↗
    </span>
  );
}

function FloatPill({ value, label, className, tone = "#ffa524" }: {
  value: string; label: string; className?: string; tone?: string;
}) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute z-20 flex flex-col items-center rounded-xl px-3.5 py-2 shadow-[0_12px_32px_-8px_rgba(0,0,0,.8)]",
        className
      )}
      style={{ background: tone, color: "#0c0c0e" }}
    >
      <b className="text-[17px] leading-none font-semibold">{value}</b>
      <span className="mt-1 text-[9.5px] tracking-[0.1em] uppercase opacity-70">{label}</span>
    </span>
  );
}

export function BentoGrid() {
  const featured = themes.filter((t) => ["signal", "paper", "terminal"].includes(t.slug));

  return (
    <section className="hairline-t section relative overflow-hidden">
      <div className="shell">
        <div className="reveal mx-auto mb-14 max-w-2xl text-center">
          <p className="eyebrow">The widget</p>
          <h2 className="mt-4 text-[clamp(1.75rem,3.4vw,2.6rem)]">
            Small enough to forget
            <br />
            <span className="text-dim">it is even there.</span>
          </h2>
        </div>

        <div className="relative grid gap-5 lg:grid-cols-3">
          <FloatPill value="3.9kb" label="gzipped" className="-top-5 left-[6%] hidden lg:flex" />
          <FloatPill value="1.2s" label="to answer" tone="#4ade80" className="-top-4 right-[8%] hidden lg:flex" />
          <FloatPill value="0" label="cookies set" tone="#7dd3fc" className="-bottom-5 left-[42%] hidden lg:flex" />

          {featured.map((t, i) => (
            <Link
              key={t.slug}
              href={`/chatbox-designs/${t.slug}`}
              className="reveal card group relative overflow-hidden p-5 pb-16 hover:-translate-y-1"
              style={{ ["--i" as string]: i }}
            >
              <ThemePreview theme={t} compact animate={false} />
              <h3 className="mt-5 text-[14.5px] font-medium transition-colors duration-200 group-hover:text-signal">
                {t.name}
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-dim">{t.tagline}</p>
              <CornerArrow />
            </Link>
          ))}
        </div>

        <div className="reveal mt-10 text-center">
          <Link
            href="/chatbox-designs"
            className="group inline-flex items-center gap-2 text-[13.5px] text-dim transition-colors hover:text-signal"
          >
            See all {themes.length} designs
            <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

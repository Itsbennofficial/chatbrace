import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { WidgetPreview } from "./widget-preview";

export function Hero() {
  return (
    <section className="noise relative overflow-hidden pt-32 pb-20 md:pt-40 md:pb-28">
      {/* Ambient ground wash. CSS gradients only — no WebGL, no canvas.
          Noise overlay above kills the banding this would otherwise show. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 50% at 50% -10%, rgba(255,165,36,0.13), transparent 70%)," +
            "radial-gradient(40% 40% at 85% 20%, rgba(255,165,36,0.06), transparent 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-hairline-lit to-transparent"
      />

      <div className="shell">
        <div className="grid items-center gap-14 lg:grid-cols-[1.12fr_0.88fr] lg:gap-14">
          {/* left column */}
          <div className="max-w-2xl">
            <div className="reveal" style={{ ["--i" as string]: 0 }}>
              <Pill href="/changelog">Now answering in 31 languages</Pill>
            </div>

            <h1
              className="reveal mt-7 text-[clamp(2.15rem,4.9vw,3.85rem)]"
              style={{ ["--i" as string]: 1 }}
            >
              Support that answers,
              <br />
              <span className="text-dim">on every page you ship.</span>
            </h1>

            <p
              className="reveal prose-body mt-6 text-[15.5px] text-dim"
              style={{ ["--i" as string]: 2 }}
            >
              Paste in what you already know — your docs, your policies, your
              FAQ. ChatBrace turns it into a chat widget that answers customers
              in seconds, in your own words, on your own site.
            </p>

            <div
              className="reveal mt-9 flex flex-wrap items-center gap-3"
              style={{ ["--i" as string]: 3 }}
            >
              <Button href="/signup" size="lg">
                Start free
              </Button>
              <Button href="/chatbox-designs" variant="outline" size="lg">
                Browse designs
              </Button>
            </div>

            <p
              className="reveal mt-5 text-[12.5px] text-dimmer"
              style={{ ["--i" as string]: 4 }}
            >
              100 free messages · No card required · Live in about four minutes
            </p>
          </div>

          {/* right column — the product, not a photograph */}
          <div
            className="reveal flex justify-center lg:justify-end"
            style={{ ["--i" as string]: 2 }}
          >
            <WidgetPreview />
          </div>
        </div>
      </div>
    </section>
  );
}

import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { HeroConstellation } from "./hero-constellation";

export function Hero() {
  return (
    <section className="noise relative min-h-[92vh] overflow-hidden pt-32 pb-20 md:pt-40 md:pb-28">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 50% at 50% -5%, rgba(255,165,36,0.14), transparent 70%)," +
            "radial-gradient(45% 40% at 12% 40%, rgba(255,165,36,0.05), transparent 70%)," +
            "radial-gradient(45% 40% at 88% 55%, rgba(125,211,252,0.05), transparent 70%)",
        }}
      />

      <HeroConstellation />

      {/* Centred column, framed by the constellation */}
      <div className="shell relative z-10">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <div className="reveal">
            <Pill href="/changelog">Now answering in 31 languages</Pill>
          </div>

          <h1
            className="reveal mt-8 text-[clamp(2.4rem,6.4vw,5rem)]"
            style={{ ["--i" as string]: 1 }}
          >
            Support that answers
            <br />
            <span className="text-dim">on every page you ship</span>
          </h1>

          <p
            className="reveal prose-body mx-auto mt-7 max-w-xl text-[15.5px] text-dim"
            style={{ ["--i" as string]: 2 }}
          >
            Paste in what you already know — your docs, your policies, your
            FAQ. ChatBrace turns it into a chat widget that answers customers
            in seconds, in your own words, on your own site.
          </p>

          <div
            className="reveal mt-10 flex flex-wrap items-center justify-center gap-3"
            style={{ ["--i" as string]: 3 }}
          >
            <Button href="/signup" size="lg">Start free</Button>
            <Button href="/chatbox-designs" variant="outline" size="lg">
              Browse designs
            </Button>
          </div>

          <p
            className="reveal mt-6 text-[12.5px] text-dimmer"
            style={{ ["--i" as string]: 4 }}
          >
            100 free messages · No card required · Live in about four minutes
          </p>
        </div>
      </div>
    </section>
  );
}

import { Button } from "@/components/ui/button";

export function CtaBand() {
  return (
    <section className="hairline-t noise relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(55% 90% at 50% 120%, rgba(255,165,36,0.16), transparent 70%)",
        }}
      />
      <div className="shell py-24 text-center md:py-32">
        <h2 className="reveal mx-auto max-w-3xl text-[clamp(2rem,4.6vw,3.4rem)]">
          Put it on your site
          <br />
          <span className="text-dim">before you finish your coffee.</span>
        </h2>
        <p
          className="reveal prose-body mx-auto mt-6 max-w-xl text-[15px] text-dim"
          style={{ ["--i" as string]: 1 }}
        >
          A hundred free messages, no card, and a playground to try it in before
          you touch a single line of your own markup.
        </p>
        <div
          className="reveal mt-9 flex flex-wrap justify-center gap-3"
          style={{ ["--i" as string]: 2 }}
        >
          <Button href="/signup" size="lg">
            Start free
          </Button>
          <Button href="/contact" variant="outline" size="lg">
            Talk to us
          </Button>
        </div>
      </div>
    </section>
  );
}

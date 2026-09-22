import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type Feature = {
  eyebrow: string;
  title: string;
  body: string;
  bullets: string[];
  href: string;
  cta: string;
  visual: React.ReactNode;
  flip?: boolean;
};

/** Alternating text/visual rows — the spine of the page. */
export function FeatureBlock({ f, index }: { f: Feature; index: number }) {
  return (
    <section className="section hairline-t">
      <div className="shell">
        <div
          className={cn(
            "grid items-center gap-12 lg:grid-cols-2 lg:gap-20",
            f.flip && "lg:[&>*:first-child]:order-2"
          )}
        >
          <div className="reveal max-w-xl" style={{ ["--i" as string]: 0 }}>
            <p className="eyebrow">{f.eyebrow}</p>
            <h2 className="mt-4 text-[clamp(1.75rem,3.4vw,2.6rem)]">
              {f.title}
            </h2>
            <p className="prose-body mt-5 text-[15px] text-dim">{f.body}</p>

            <ul className="mt-7 flex flex-col gap-3">
              {f.bullets.map((b) => (
                <li key={b} className="flex items-start gap-3 text-[14px]">
                  <span className="mt-[7px] size-1 shrink-0 rounded-full bg-signal" />
                  <span className="text-dim">{b}</span>
                </li>
              ))}
            </ul>

            <div className="mt-9">
              <Button href={f.href} variant="outline">
                {f.cta}
              </Button>
            </div>
          </div>

          <div
            className="reveal flex justify-center"
            style={{ ["--i" as string]: 1 }}
          >
            {f.visual}
          </div>
        </div>
      </div>
    </section>
  );
}

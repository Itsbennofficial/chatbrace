import Link from "next/link";
import { cn } from "@/lib/utils";

/** Announcement pill: small dot, label, optional link arrow. */
export function Pill({
  children,
  href,
  className,
}: {
  children: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const inner = (
    <>
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-signal opacity-60 [animation-duration:2.4s] motion-reduce:hidden" />
        <span className="relative inline-flex size-1.5 rounded-full bg-signal" />
      </span>
      <span className="text-dim transition-colors duration-200 group-hover:text-paper">
        {children}
      </span>
      {href ? (
        <span className="text-dimmer transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-signal">
          →
        </span>
      ) : null}
    </>
  );

  const cls = cn(
    "group inline-flex items-center gap-2.5 rounded-full border border-hairline",
    "bg-surface/60 px-3.5 py-1.5 text-[12.5px] backdrop-blur-sm",
    "transition-colors duration-200 hover:border-hairline-lit",
    className
  );

  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

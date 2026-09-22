import { cn } from "@/lib/utils";

/**
 * Label slides up and out while a duplicate rises into its place.
 * Pure CSS — the parent's :hover drives it (see .flip in globals.css).
 * aria-hidden on the duplicate so screen readers hear the label once.
 */
export function FlipText({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <span className={cn("flip", className)}>
      <span className="flip__in">{children}</span>
      <span className="flip__out" aria-hidden="true">
        {children}
      </span>
    </span>
  );
}

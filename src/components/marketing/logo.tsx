import { cn } from "@/lib/utils";

/**
 * ChatBrace mark: a bracket pair closing around a conversation dot.
 * "Brace" — the punctuation and the support sense, same glyph.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-[18px] shrink-0"
        aria-hidden="true"
      >
        <path
          d="M9.2 3.5C6.4 3.5 6.6 8.4 5.2 10.4c-.5.8-1.2 1.3-2 1.6 .8.3 1.5.8 2 1.6 1.4 2 1.2 6.9 4 6.9"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.8 3.5c2.8 0 2.6 4.9 4 6.9.5.8 1.2 1.3 2 1.6-.8.3-1.5.8-2 1.6-1.4 2-1.2 6.9-4 6.9"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="1.9" fill="var(--color-signal)" />
      </svg>
      <span className="text-[15px] font-medium tracking-[-0.02em]">
        ChatBrace
      </span>
    </span>
  );
}

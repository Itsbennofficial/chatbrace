import Link from "next/link";
import { cn } from "@/lib/utils";
import { FlipText } from "./flip-text";

type Variant = "signal" | "outline" | "ghost";
type Size = "sm" | "md" | "lg";

const base =
  "group relative inline-flex items-center justify-center gap-2 rounded-full font-medium " +
  "whitespace-nowrap cursor-pointer select-none " +
  "transition-[background-color,border-color,color,transform] duration-200 ease-[var(--ease-out-quart)] " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-45";

const variants: Record<Variant, string> = {
  signal:
    "bg-signal text-[#1a0f00] border border-signal hover:bg-signal-lit hover:border-signal-lit",
  outline:
    "border border-hairline text-paper bg-transparent hover:border-hairline-lit hover:bg-surface",
  ghost: "text-dim hover:text-paper bg-transparent border border-transparent",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3.5 text-[13px]",
  md: "h-10 px-5 text-sm",
  lg: "h-12 px-7 text-[15px]",
};

type Props = {
  children: string;
  href?: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  flip?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({
  children,
  href,
  variant = "signal",
  size = "md",
  className,
  flip = true,
  ...props
}: Props) {
  const cls = cn(base, variants[variant], sizes[size], className);
  const label = flip ? <FlipText>{children}</FlipText> : children;

  if (href) {
    const external = href.startsWith("http");
    return (
      <Link
        href={href}
        className={cls}
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        {label}
      </Link>
    );
  }
  return (
    <button className={cls} {...props}>
      {label}
    </button>
  );
}

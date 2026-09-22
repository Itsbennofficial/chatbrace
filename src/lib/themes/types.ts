/** The four structural layouts. Only these ship in widget.js. */
export type Layout = "bubble" | "sheet" | "panel" | "inline";

export type ThemeTokens = {
  /** widget surface */
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  /** the accent — send button, user bubble */
  accent: string;
  onAccent: string;
  /** bot bubble */
  botBg: string;
  botText: string;
  /** shape + motion */
  radius: number;
  bubbleRadius: number;
  font: "mono" | "sans" | "serif";
  shadow: "none" | "soft" | "hard" | "glow";
  motion: "calm" | "snappy" | "spring";
};

export type Theme = {
  slug: string;
  name: string;
  layout: Layout;
  /** Source is copyable by anyone on these; the rest are paid-plan only. */
  sourceOpen: boolean;
  tagline: string;
  /** Long-form, indexable. Why you would pick this one. */
  rationale: string;
  /** The CSS idea behind it — real technical content, not filler. */
  technique: string;
  /** Honest accessibility note per design. */
  a11y: string;
  bestFor: string[];
  tokens: ThemeTokens;
};

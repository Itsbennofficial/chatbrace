/** The four structural layouts. Only these ship in widget.js. */
export type Layout = "bubble" | "sheet" | "panel" | "inline";

export type ThemeTokens = {
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  botBg: string;
  botText: string;
  radius: number;
  bubbleRadius: number;
  font: "mono" | "sans" | "serif";
  shadow: "none" | "soft" | "hard" | "glow";
  motion: "calm" | "snappy" | "spring";
};

/**
 * Composition, not colour. This is what makes two designs on the same
 * palette read as genuinely different products rather than recolours:
 * where the chrome sits, whether there is an avatar at all, what shape
 * a message takes, and how a reply arrives.
 */
export type ThemeStyle = {
  /** How much furniture sits above the transcript. */
  chrome: "full" | "minimal" | "none" | "floating" | "gradient" | "handle";
  avatar: "circle" | "square" | "squircle" | "dot" | "none";
  /** Message shape. `plain` has no fill — the text sits on the ground. */
  bubble: "round" | "block" | "tail" | "card" | "plain" | "pill" | "underline";
  /** `split` puts the visitor right; `left` runs everything down one rail. */
  align: "split" | "left";
  composer: "pill" | "flat" | "bare" | "boxed";
  density: "airy" | "normal" | "compact";
  /** How a message lands. */
  entry: "fade" | "slide" | "pop" | "type";
  typing: "dots" | "bar" | "pulse" | "caret";
  /** Optional furniture, per design. */
  extras: Array<"timestamp" | "chips" | "status" | "sources" | "receipt" | "divider" | "prefix">;
};

export type Theme = {
  slug: string;
  name: string;
  layout: Layout;
  /** Source is copyable by anyone on these; the rest need a plan. */
  sourceOpen: boolean;
  tagline: string;
  rationale: string;
  technique: string;
  a11y: string;
  bestFor: string[];
  tokens: ThemeTokens;
  style: ThemeStyle;
};

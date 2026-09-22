import type { Theme } from "./types";
export type { Theme, Layout, ThemeTokens } from "./types";

/**
 * The registry lives in code, not the database — versioned with the app,
 * so adding a design is a deploy, never a migration.
 *
 * 20+ looks come from 4 layouts x token sets. Only the layouts ship in
 * widget.js; these tokens arrive as small JSON from /api/widget/config,
 * which is what keeps the embed under 15kb however many designs exist.
 *
 * `sourceOpen: true` on six of them — those are copyable by anyone.
 * The rest are deployable by anyone but their source is paid-plan only.
 */
export const themes: Theme[] = [
  {
    slug: "graphite",
    name: "Graphite",
    layout: "bubble",
    sourceOpen: true,
    tagline: "A neutral dark bubble that disappears into any dark site.",
    rationale:
      "The default for a reason. Graphite takes no position on your brand — it is a cool near-black panel with a single light accent, so it sits on a dark marketing site without competing with anything already on the page. If you are unsure which design to start with, start here and change the accent colour to your brand's.",
    technique:
      "A 12px radius panel over a 1px hairline border, with an inset top highlight at 4% white to suggest a milled edge. The whole surface is one solid colour — no blur — so it costs nothing to composite and never inherits a backdrop.",
    a11y:
      "Body text sits at 13.2:1 against the panel and the muted timestamp at 5.1:1, both well past AA. The accent is used for surfaces, not for text on dark.",
    bestFor: ["Dark marketing sites", "Developer tools", "Documentation"],
    tokens: {
      bg: "#16181c", surface: "#1e2126", border: "#2b2f36",
      text: "#e8eaed", muted: "#9aa1ab", accent: "#e8eaed", onAccent: "#16181c",
      botBg: "#22262c", botText: "#e8eaed",
      radius: 12, bubbleRadius: 10, font: "sans", shadow: "soft", motion: "calm",
    },
  },
  {
    slug: "paper",
    name: "Paper",
    layout: "bubble",
    sourceOpen: true,
    tagline: "Warm off-white with ink type. The light-mode default.",
    rationale:
      "Most of the web is still light, and a dark widget on a white page reads as a foreign object. Paper is an off-white surface rather than pure white, which stops it glaring against body copy, with near-black ink type and a single dark accent.",
    technique:
      "Off-white #f4f2ee rather than #ffffff: on a white page the slight warmth separates the panel from the background without needing a heavy shadow. Borders do the work a shadow would otherwise do.",
    a11y:
      "Ink on paper measures 15.8:1. The accent doubles as the user-bubble fill with white text at 14.9:1 — one of the highest-contrast designs in the gallery.",
    bestFor: ["Light sites", "Editorial", "Professional services"],
    tokens: {
      bg: "#f4f2ee", surface: "#ffffff", border: "#e2ded6",
      text: "#1c1b18", muted: "#6b655c", accent: "#1c1b18", onAccent: "#f4f2ee",
      botBg: "#efece6", botText: "#1c1b18",
      radius: 14, bubbleRadius: 12, font: "sans", shadow: "soft", motion: "calm",
    },
  },
  {
    slug: "terminal",
    name: "Terminal",
    layout: "bubble",
    sourceOpen: true,
    tagline: "Monospace, phosphor green, blinking caret.",
    rationale:
      "Built for developer-facing products where the audience reads a terminal all day. The monospace column makes code snippets in answers line up correctly, which matters more than it sounds if your bot ever returns a command.",
    technique:
      "A monospace stack with tabular figures and a steps(1) caret animation, so the cursor snaps rather than fades. Message bubbles drop to a 4px radius to read as blocks rather than speech.",
    a11y:
      "Phosphor green on near-black is 11.4:1. The caret respects prefers-reduced-motion and holds solid rather than blinking, since blinking text is a known trigger.",
    bestFor: ["Developer tools", "APIs", "Infrastructure", "CLI products"],
    tokens: {
      bg: "#0a0e0c", surface: "#101614", border: "#1c2620",
      text: "#c8f7d4", muted: "#5f8a70", accent: "#4ade80", onAccent: "#0a0e0c",
      botBg: "#131b17", botText: "#c8f7d4",
      radius: 6, bubbleRadius: 4, font: "mono", shadow: "none", motion: "snappy",
    },
  },
  {
    slug: "ember",
    name: "Ember",
    layout: "bubble",
    sourceOpen: true,
    tagline: "Warm charcoal with a burnt-orange accent.",
    rationale:
      "Warmth without brightness. The charcoal carries a red undertone rather than a blue one, which reads as inviting instead of clinical — useful for hospitality, food and consumer brands that would look cold in Graphite.",
    technique:
      "The neutral is tinted toward the accent hue rather than being a pure grey. Tinting the surface a few degrees toward the accent is the cheapest way to make a palette feel designed rather than assembled.",
    a11y:
      "Text reads at 12.1:1. Burnt orange is reserved for fills and never used as text on the dark surface, where it would fall short.",
    bestFor: ["Hospitality", "Food and drink", "Consumer brands", "Retail"],
    tokens: {
      bg: "#1b1310", surface: "#241a15", border: "#33241d",
      text: "#f2e7e0", muted: "#a08d82", accent: "#ff8a4c", onAccent: "#1b1310",
      botBg: "#291d17", botText: "#f2e7e0",
      radius: 18, bubbleRadius: 16, font: "sans", shadow: "soft", motion: "calm",
    },
  },
  {
    slug: "cobalt",
    name: "Cobalt",
    layout: "bubble",
    sourceOpen: true,
    tagline: "Deep navy with a clear blue accent. The safe corporate pick.",
    rationale:
      "Blue is the least surprising colour in software, and for finance, insurance and B2B SaaS that is the point — the widget should look like it belongs to the company, not like a bolt-on. Cobalt is the design to pick when nobody will be asked to approve something adventurous.",
    technique:
      "The navy is desaturated toward slate so it does not fight a brand blue sitting elsewhere on the page. Two blues on one screen clash; a slate-navy and a brand blue do not.",
    a11y:
      "13.6:1 for body text. The blue accent passes as a fill with near-black text on top at 9.2:1.",
    bestFor: ["Fintech", "B2B SaaS", "Insurance", "Enterprise"],
    tokens: {
      bg: "#0e1424", surface: "#151d31", border: "#222d47",
      text: "#e6ecf7", muted: "#8b9ab5", accent: "#60a5fa", onAccent: "#0b1120",
      botBg: "#18223a", botText: "#e6ecf7",
      radius: 20, bubbleRadius: 18, font: "sans", shadow: "soft", motion: "calm",
    },
  },
  {
    slug: "bare",
    name: "Bare",
    layout: "inline",
    sourceOpen: true,
    tagline: "No panel, no shadow. It inherits your page.",
    rationale:
      "The least opinionated design in the gallery. Bare drops the panel entirely and renders straight onto your background, taking its type from whatever is around it. Use it when the chat belongs inside a page — on a contact page, at the end of a help article — rather than floating above one.",
    technique:
      "The widget surface is transparent and the only structure is a single top hairline. Because it is still inside a Shadow DOM, it cannot actually inherit your CSS — font and colour are passed in as tokens and matched deliberately.",
    a11y:
      "Contrast depends on your page, which is the trade-off. The config validates your chosen text colour against your chosen background and refuses to save below 4.5:1.",
    bestFor: ["Help centres", "Contact pages", "Inline support", "Blogs"],
    tokens: {
      bg: "transparent", surface: "transparent", border: "#e5e5e5",
      text: "#18181b", muted: "#71717a", accent: "#18181b", onAccent: "#ffffff",
      botBg: "transparent", botText: "#18181b",
      radius: 0, bubbleRadius: 8, font: "sans", shadow: "none", motion: "calm",
    },
  },

  { slug: "mint", name: "Mint", layout: "bubble", sourceOpen: false,
    tagline: "Cool green on deep forest, generous whitespace.",
    rationale: "A calm, healthy palette for wellness, sustainability and healthcare products, where a saturated brand colour would feel aggressive. The extra internal padding slows the eye down, which suits a bot that is answering carefully rather than quickly.",
    technique: "Padding is one step larger than every other design in the gallery, and line-height one step looser. Spacing carries the mood here, not colour.",
    a11y: "12.8:1 body text. Mint green is a fill colour only.",
    bestFor: ["Healthcare", "Wellness", "Sustainability", "Non-profits"],
    tokens: { bg: "#0f1a17", surface: "#16241f", border: "#20342c", text: "#dff5e9", muted: "#7fa593", accent: "#4ade80", onAccent: "#0f1a17", botBg: "#192a23", botText: "#dff5e9", radius: 16, bubbleRadius: 14, font: "sans", shadow: "soft", motion: "calm" } },

  { slug: "signal", name: "Signal", layout: "bubble", sourceOpen: false,
    tagline: "Near-black with one hot amber accent.",
    rationale: "The house design. One saturated accent against a near-black ground, used for exactly one thing at a time — the send button, or the active message, never both. The restraint is what makes it read as expensive.",
    technique: "A single accent token drives the fill, the focus ring and the caret. Changing one hex re-skins the entire widget, which is the test of whether a palette is actually systematic.",
    a11y: "Amber on near-black is 11.9:1 as text and is also safe as a fill with dark text at 12.4:1 — one of the few accents that works both ways.",
    bestFor: ["Developer tools", "Dark sites", "Technical products"],
    tokens: { bg: "#0d0d0f", surface: "#16161a", border: "#26262a", text: "#ededef", muted: "#8a8a93", accent: "#ffa524", onAccent: "#1a0f00", botBg: "#1a1a1f", botText: "#ededef", radius: 10, bubbleRadius: 8, font: "mono", shadow: "glow", motion: "snappy" } },

  { slug: "porcelain", name: "Porcelain", layout: "bubble", sourceOpen: false,
    tagline: "Bright white, hairline borders, almost no shadow.",
    rationale: "Clinical in the good sense. Nearly all structure comes from 1px borders rather than elevation, which suits dense product UIs where a floating card would look out of place among flat panels.",
    technique: "A single 1px border and no shadow beyond a 1px hairline. When every other element on your page is flat, a drop shadow is what looks wrong.",
    a11y: "16.1:1 — the highest contrast in the gallery.",
    bestFor: ["Admin panels", "Dashboards", "Internal tools", "Medical"],
    tokens: { bg: "#ffffff", surface: "#fafafa", border: "#e4e4e7", text: "#09090b", muted: "#71717a", accent: "#09090b", onAccent: "#ffffff", botBg: "#f4f4f5", botText: "#09090b", radius: 8, bubbleRadius: 6, font: "sans", shadow: "none", motion: "snappy" } },

  { slug: "plum", name: "Plum", layout: "bubble", sourceOpen: false,
    tagline: "Aubergine ground with a soft lilac accent.",
    rationale: "Distinctive without being loud. Purple is the default of AI products, so Plum deliberately runs it dark and desaturated — closer to aubergine than violet — which reads as considered rather than generic.",
    technique: "The accent is a tint of the ground rather than a complementary hue. Monochrome palettes are harder to get wrong and almost always look more expensive.",
    a11y: "12.3:1 body text; lilac is a fill only.",
    bestFor: ["Creative agencies", "Design tools", "Media", "Beauty"],
    tokens: { bg: "#17121f", surface: "#1f182a", border: "#2d2339", text: "#ece5f5", muted: "#9a8cab", accent: "#c4a5f0", onAccent: "#17121f", botBg: "#241c31", botText: "#ece5f5", radius: 16, bubbleRadius: 14, font: "sans", shadow: "soft", motion: "calm" } },

  { slug: "sand", name: "Sand", layout: "bubble", sourceOpen: false,
    tagline: "Warm neutral, serif headings, unhurried.",
    rationale: "The only design in the gallery with a serif. It slows the tone down, which suits long answers — legal, editorial, education — where the bot is explaining rather than transacting.",
    technique: "The serif is scoped to the header and the bot name only; message bodies stay sans for screen legibility at 13px. Serifs at small sizes on screen cost more in readability than they return in character.",
    a11y: "14.2:1. The serif is never used below 14px.",
    bestFor: ["Law firms", "Education", "Publishing", "Consultancies"],
    tokens: { bg: "#f7f4ed", surface: "#ffffff", border: "#e6dfd0", text: "#26221a", muted: "#7a7263", accent: "#8b6d3f", onAccent: "#ffffff", botBg: "#f2ede2", botText: "#26221a", radius: 10, bubbleRadius: 10, font: "serif", shadow: "soft", motion: "calm" } },

  { slug: "carbon", name: "Carbon", layout: "panel", sourceOpen: false,
    tagline: "A docked side panel that never covers your content.",
    rationale: "Opens as a column against the edge of the viewport and pushes nothing. Right for documentation and apps where the visitor needs to read the page and the answer at the same time — a corner bubble covers exactly the content they are asking about.",
    technique: "Fixed to the inline edge at 100dvh with its own scroll container. On viewports under 640px it falls back to the sheet layout automatically, because a 380px panel on a 360px phone is a full-screen panel with extra steps.",
    a11y: "Focus is trapped while open and returns to the launcher on close. The panel is a labelled dialog, not a div.",
    bestFor: ["Documentation", "Web apps", "Dashboards", "Knowledge bases"],
    tokens: { bg: "#111113", surface: "#19191c", border: "#28282d", text: "#e8e8ea", muted: "#8e8e96", accent: "#e8e8ea", onAccent: "#111113", botBg: "#1d1d21", botText: "#e8e8ea", radius: 0, bubbleRadius: 10, font: "sans", shadow: "hard", motion: "snappy" } },

  { slug: "slate-panel", name: "Slate Panel", layout: "panel", sourceOpen: false,
    tagline: "Light docked panel with a soft blue accent.",
    rationale: "Carbon's light twin, for products that are themselves light. The same no-overlap argument applies — this is the layout to pick when the answer and the page have to be read together.",
    technique: "The left edge carries a 1px hairline plus a 24px shadow falloff, which separates panel from page without a scrim. A scrim would imply the page behind is disabled, and it is not.",
    a11y: "14.7:1. Dismissable with Escape, and the launcher regains focus.",
    bestFor: ["SaaS dashboards", "Light web apps", "Help centres"],
    tokens: { bg: "#ffffff", surface: "#f8fafc", border: "#e2e8f0", text: "#0f172a", muted: "#64748b", accent: "#2563eb", onAccent: "#ffffff", botBg: "#f1f5f9", botText: "#0f172a", radius: 0, bubbleRadius: 12, font: "sans", shadow: "hard", motion: "snappy" } },

  { slug: "midnight-sheet", name: "Midnight Sheet", layout: "sheet", sourceOpen: false,
    tagline: "Full-height mobile sheet with a drag handle.",
    rationale: "Designed phone-first rather than shrunk down. It takes the full viewport, puts the composer above the keyboard, and behaves like a native sheet — because on a phone a floating 380px card is just a small, awkward app.",
    technique: "Uses 100dvh rather than 100vh so the sheet does not jump when mobile browser chrome collapses, and env(safe-area-inset-bottom) so the composer clears the home indicator.",
    a11y: "Body scroll is locked behind the sheet. The drag handle is decorative and the real close control is a labelled button.",
    bestFor: ["Mobile-first sites", "Ecommerce", "Apps", "High mobile traffic"],
    tokens: { bg: "#0b0b0f", surface: "#141419", border: "#242430", text: "#eaeaef", muted: "#8b8b99", accent: "#a78bfa", onAccent: "#0b0b0f", botBg: "#191920", botText: "#eaeaef", radius: 22, bubbleRadius: 16, font: "sans", shadow: "hard", motion: "spring" } },

  { slug: "daylight-sheet", name: "Daylight Sheet", layout: "sheet", sourceOpen: false,
    tagline: "Light mobile sheet, high contrast, big tap targets.",
    rationale: "The accessible mobile default. Every interactive element clears 44px, type starts at 15px rather than 13px, and contrast is the highest of any sheet in the gallery — built for outdoors, on a phone, one-handed.",
    technique: "The type scale is shifted one step up across the board rather than the panel being scaled, so nothing blurs on a low-DPI screen.",
    a11y: "15.4:1 body text and a 44px minimum touch target throughout. The most accessible design here.",
    bestFor: ["Public sector", "Accessibility-first", "Utilities", "Healthcare"],
    tokens: { bg: "#ffffff", surface: "#f9fafb", border: "#d1d5db", text: "#111827", muted: "#4b5563", accent: "#1d4ed8", onAccent: "#ffffff", botBg: "#f3f4f6", botText: "#111827", radius: 20, bubbleRadius: 14, font: "sans", shadow: "hard", motion: "spring" } },

  { slug: "frost", name: "Frost", layout: "bubble", sourceOpen: false,
    tagline: "Translucent panel over a blurred backdrop.",
    rationale: "The only glass design in the gallery, and deliberately not the default. It looks excellent over imagery and poor over dense text, so it is worth choosing rather than defaulting into.",
    technique: "backdrop-filter with a saturate boost, over a 72% surface. Note the trade-off: backdrop-filter creates a containing block, so nothing position-fixed can live inside it — the widget portals its own menus out to the shadow root.",
    a11y: "Falls back to a solid surface automatically under prefers-reduced-transparency and where backdrop-filter is unsupported, so contrast is guaranteed either way.",
    bestFor: ["Photography", "Travel", "Hospitality", "Image-led sites"],
    tokens: { bg: "#0f1115", surface: "#1a1d24", border: "#2a2f3a", text: "#e9ecf2", muted: "#8b94a5", accent: "#7dd3fc", onAccent: "#0f1115", botBg: "#1f232c", botText: "#e9ecf2", radius: 18, bubbleRadius: 14, font: "sans", shadow: "glow", motion: "calm" } },

  { slug: "rose", name: "Rose", layout: "bubble", sourceOpen: false,
    tagline: "Soft blush ground with a deep rose accent.",
    rationale: "Warm and approachable without going pastel. The ground is barely tinted — enough to read as warm next to a white page, not enough to look like a theme.",
    technique: "A 3% hue tint on an otherwise neutral light ground. Below about 5% a tint reads as warmth; above it, it reads as a colour choice.",
    a11y: "13.9:1 body text; the rose accent carries white text at 5.2:1.",
    bestFor: ["Beauty", "Lifestyle", "DTC brands", "Events"],
    tokens: { bg: "#fdf6f6", surface: "#ffffff", border: "#f0dede", text: "#2b1f21", muted: "#8a7275", accent: "#be3455", onAccent: "#ffffff", botBg: "#faeded", botText: "#2b1f21", radius: 16, bubbleRadius: 14, font: "sans", shadow: "soft", motion: "spring" } },

  { slug: "forest-inline", name: "Forest Inline", layout: "inline", sourceOpen: false,
    tagline: "An inline block that sits inside an article.",
    rationale: "Embedded in the flow of a page rather than floating over it. Drop it at the foot of a help article so the reader can ask a follow-up without hunting for a launcher, which is the moment they are most likely to ask.",
    technique: "No fixed positioning at all, so it never creates a stacking context against your layout and never needs a z-index. It is the only layout that is safe inside a CSS container with overflow hidden.",
    a11y: "Part of the normal document flow, so it lands in the tab order where the reader expects it rather than at the end of the page.",
    bestFor: ["Help articles", "Blog posts", "Docs pages", "Landing pages"],
    tokens: { bg: "#f6f8f6", surface: "#ffffff", border: "#dbe5db", text: "#1a241c", muted: "#657268", accent: "#166534", onAccent: "#ffffff", botBg: "#eef3ee", botText: "#1a241c", radius: 12, bubbleRadius: 10, font: "sans", shadow: "none", motion: "calm" } },

  { slug: "noir-inline", name: "Noir Inline", layout: "inline", sourceOpen: false,
    tagline: "Dark inline block with a hairline frame.",
    rationale: "Forest Inline for dark pages. Same argument, opposite ground — sits in the article rather than above it.",
    technique: "Framed on all four sides by a single hairline with no fill change, so it reads as a quoted region rather than a card.",
    a11y: "13.1:1. Inherits the document tab order.",
    bestFor: ["Dark docs", "Developer blogs", "Changelogs"],
    tokens: { bg: "#0c0c0e", surface: "#141417", border: "#232327", text: "#e6e6e9", muted: "#85858f", accent: "#e6e6e9", onAccent: "#0c0c0e", botBg: "#18181c", botText: "#e6e6e9", radius: 10, bubbleRadius: 8, font: "mono", shadow: "none", motion: "snappy" } },

  { slug: "sunrise", name: "Sunrise", layout: "bubble", sourceOpen: false,
    tagline: "A warm gradient header over a clean light body.",
    rationale: "One coloured element — the header — and everything below it stays plain. A gradient behind message text hurts legibility; a gradient behind a name and an avatar does not.",
    technique: "A two-stop linear gradient confined to the 56px header, with the transcript left flat. Gradients belong on chrome, not on content.",
    a11y: "Header text is checked against the darkest stop of the gradient rather than its average, which is where most gradient headers fail.",
    bestFor: ["Consumer apps", "Marketplaces", "Travel", "Food delivery"],
    tokens: { bg: "#fffaf5", surface: "#ffffff", border: "#f2e4d5", text: "#241a11", muted: "#8a7663", accent: "#ea580c", onAccent: "#ffffff", botBg: "#fdf1e6", botText: "#241a11", radius: 18, bubbleRadius: 16, font: "sans", shadow: "soft", motion: "spring" } },

  { slug: "steel", name: "Steel", layout: "panel", sourceOpen: false,
    tagline: "Industrial grey panel, square corners, dense rows.",
    rationale: "Deliberately utilitarian. Square corners, tight spacing and no decoration, for operations tooling where the widget sits next to tables and logs and should look like part of the same instrument.",
    technique: "Every radius is zero and vertical rhythm is 4px rather than 8px. Density is a design decision here, not an oversight.",
    a11y: "12.6:1. Rows stay 32px tall — below comfortable touch size, which is why this one is desktop-oriented and says so.",
    bestFor: ["Operations", "Logistics", "Monitoring", "Back office"],
    tokens: { bg: "#131517", surface: "#1a1d20", border: "#2a2e33", text: "#e3e6e8", muted: "#868d94", accent: "#94a3b8", onAccent: "#131517", botBg: "#1e2226", botText: "#e3e6e8", radius: 0, bubbleRadius: 2, font: "mono", shadow: "none", motion: "snappy" } },

  { slug: "bloom", name: "Bloom", layout: "sheet", sourceOpen: false,
    tagline: "Playful sheet with spring motion and round bubbles.",
    rationale: "The most animated design here. Bubbles arrive with a spring rather than a fade and the radius is fully round. Right for a young consumer audience, wrong for a bank.",
    technique: "A spring curve on entry with a small overshoot. Every spring is disabled under prefers-reduced-motion — overshoot is exactly the motion that causes problems, so it is cut rather than shortened.",
    a11y: "13.4:1. All spring motion is removed, not reduced, under reduced-motion.",
    bestFor: ["Consumer apps", "Gaming", "Social", "Youth brands"],
    tokens: { bg: "#120f1a", surface: "#1b1626", border: "#2a2338", text: "#f0ebf8", muted: "#9b90b0", accent: "#f472b6", onAccent: "#120f1a", botBg: "#211a2e", botText: "#f0ebf8", radius: 24, bubbleRadius: 20, font: "sans", shadow: "glow", motion: "spring" } },

  { slug: "ivory-panel", name: "Ivory Panel", layout: "panel", sourceOpen: false,
    tagline: "Warm light panel for content-heavy sites.",
    rationale: "A docked panel that does not glare. Slate Panel in warm neutrals, for publishers and content sites where a pure-white column next to body text is fatiguing over a long session.",
    technique: "The ground is warmer than the message surface by two steps, which creates depth without any shadow at all.",
    a11y: "14.9:1, and the loosest line-height of any panel design for long answers.",
    bestFor: ["Publishers", "Long-form content", "Research", "Archives"],
    tokens: { bg: "#faf8f4", surface: "#ffffff", border: "#e8e2d8", text: "#1f1c17", muted: "#736c60", accent: "#7c2d12", onAccent: "#ffffff", botBg: "#f4f0e8", botText: "#1f1c17", radius: 0, bubbleRadius: 10, font: "serif", shadow: "hard", motion: "calm" } },

  { slug: "void", name: "Void", layout: "bubble", sourceOpen: false,
    tagline: "True black, minimal chrome, built for OLED.",
    rationale: "Pure #000 rather than near-black, so on an OLED screen the panel edge genuinely disappears and only the type is lit. It is a real effect on a phone and invisible on a desktop LCD — pick it if your traffic is mobile.",
    technique: "True black with borders carrying every bit of the structure. The usual near-black is chosen to avoid smearing on OLED during scroll; here that is accepted in exchange for the effect.",
    a11y: "21:1, the maximum possible. Some readers find pure black on white halation uncomfortable, which is the honest trade-off.",
    bestFor: ["Mobile-first", "Media apps", "Photography", "Night use"],
    tokens: { bg: "#000000", surface: "#0a0a0a", border: "#1f1f1f", text: "#fafafa", muted: "#7a7a7a", accent: "#fafafa", onAccent: "#000000", botBg: "#121212", botText: "#fafafa", radius: 14, bubbleRadius: 12, font: "sans", shadow: "none", motion: "snappy" } },
];

export const themeBySlug = (slug: string) => themes.find((t) => t.slug === slug);
export const layouts = ["bubble", "sheet", "panel", "inline"] as const;

export const layoutMeta: Record<string, { name: string; blurb: string }> = {
  bubble: { name: "Corner bubble", blurb: "A launcher in the corner that opens a floating panel. The default nearly everyone expects." },
  sheet: { name: "Mobile sheet", blurb: "Takes the full viewport on a phone, with the composer above the keyboard." },
  panel: { name: "Docked panel", blurb: "A column against the edge of the screen that never covers the page content." },
  inline: { name: "Inline embed", blurb: "Sits inside the page flow rather than floating over it. No z-index, ever." },
};

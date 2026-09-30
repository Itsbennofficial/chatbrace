export const site = {
  name: "ChatBrace",
  domain: "chatbrace.com",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://chatbrace.com",
  tagline: "Support that answers, on every page you ship.",
  description:
    "ChatBrace turns your own documentation into a chat widget that answers customer questions in seconds. One script tag, twenty-plus designs, and a knowledge base you control.",
} as const;

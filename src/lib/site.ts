export const site = {
  name: "ChatBrace",
  domain: "chatbrace.com",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://chatbrace.com",
  tagline: "Support that answers, on every page you ship.",
  description:
    "ChatBrace turns your own documentation into a chat widget that answers customer questions in seconds. One script tag, twenty-plus designs, and a knowledge base you control.",
} as const;

/**
 * Widget key of the assistant on our own site (see worker/site-bot.ts, which
 * creates the chatbot it names). A constant, not an env var: the static pages
 * carry it in their HTML, and a widget key is public by design. Where the
 * chatbot has not been seeded the widget finds nothing and stays hidden.
 */
export const SITE_ASSISTANT_KEY = "cb_site_chatbrace";

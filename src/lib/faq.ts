/** Shared by the client accordion and the server-rendered FAQPage JSON-LD. */
export const faqData = [
  {
    q: "How does it learn about my business?",
    a: "You paste it in. Documentation, policies, an FAQ, product notes — plain text, no formatting rules, no training step. Save it and the next answer already uses it. Starter holds 10,000 characters, Growth 50,000, Pro 150,000.",
  },
  {
    q: "What happens when it doesn't know something?",
    a: "It says so rather than inventing an answer, using the fallback message you write. Every unanswered question lands in your dashboard, which is the fastest signal you'll get about what's missing from your own documentation.",
  },
  {
    q: "Will it slow my site down?",
    a: "The widget is under 8kb gzipped and loads after your page is interactive, so it never competes with your own content. Our CI fails the build if it ever crosses 15kb. It renders inside a Shadow DOM, so it cannot inherit or leak styles.",
  },
  {
    q: "Are the designs locked behind a plan?",
    a: "No. Every design works on every plan, including the free trial — pick any one and deploy it. The paid feature is copying the source code of a design to use outside ChatBrace, which is available on six designs to anyone and on the rest to paid plans.",
  },
  {
    q: "Who owns the conversations?",
    a: "You do. Export or delete them whenever you like, and set a retention window so it happens automatically. We're a processor acting on your instructions — there's a DPA and a named sub-processor list, and EU data stays on EU infrastructure.",
  },
  {
    q: "What does it cost if I go over my messages?",
    a: "$4 per additional 1,000 messages, and we email you at 80% and 100% first. Paid plans are never cut off mid-period — a chatbot that goes silent during your busiest week is worse for you than an overage line is.",
  },
] as const;

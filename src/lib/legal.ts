/**
 * Plain-language drafts. Google's OAuth consent screen requires a published
 * privacy policy and terms URL before the app leaves Testing, so these must
 * exist before launch rather than after. A lawyer reviews before launch.
 */
export type LegalDoc = {
  slug: string;
  title: string;
  summary: string;
  updated: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
};

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: "privacy",
    title: "Privacy policy",
    summary:
      "What we collect, why, where it lives, and how to get rid of it. Short version: your visitors' messages pass through us to a model provider, we keep them for you, and you can delete them whenever you like.",
    updated: "22 September 2026",
    sections: [
      {
        heading: "Who is responsible for what",
        paragraphs: [
          "Two different relationships run through this product, and it matters which one you are in.",
          "For your ChatBrace account — your email, your billing details, your settings — we are the controller and this policy governs it.",
          "For the conversations your visitors have with your chatbot, you are the controller and we are your processor. We act on your instructions, we do not decide what to do with that data, and our Data Processing Agreement sets out the terms.",
        ],
      },
      {
        heading: "What we collect",
        paragraphs: ["Deliberately little."],
        bullets: [
          "Account: your email, name, hashed password, and your plan.",
          "Chatbot configuration: the knowledge text you paste, your chosen design, your allowed domains.",
          "Conversations: the messages your visitors send and the answers given, with token counts, latency and cost per message.",
          "A pseudonymised visitor identifier — a salted hash of IP and user agent, never the raw IP — used purely for rate limiting.",
          "No advertising identifiers, no cross-site tracking, and no cookies set on your visitors by default.",
        ],
      },
      {
        heading: "Sub-processors",
        paragraphs: [
          "To generate an answer we send your knowledge text and the visitor's message to a large language model provider. That provider is named on our sub-processor list, which we keep current, and we notify account holders before it changes.",
          "We do not permit providers to train models on your data. Where a provider offers a zero-retention endpoint, we use it.",
        ],
      },
      {
        heading: "Where it lives",
        paragraphs: [
          "Our infrastructure is in the European Union, so data stays in the EU by default. Where a model provider processes data outside the EU, that transfer is covered by Standard Contractual Clauses and disclosed on the sub-processor list.",
        ],
      },
      {
        heading: "How long we keep it",
        paragraphs: [
          "Conversations are kept until you delete them, or automatically after the retention window you set. Account records are kept while your account is open and for as long afterwards as tax law requires of us. Delete your account and conversation data goes with it.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          "If you are in the EU or UK you can ask for a copy of your data, correction, deletion, restriction, or portability, and you can object to processing. Write to privacy@chatbrace.com and we will respond within 30 days.",
          "If your visitor asks you to delete their conversation, you can do it yourself from your dashboard without contacting us.",
        ],
      },
    ],
  },
  {
    slug: "terms",
    title: "Terms of service",
    summary:
      "The agreement between you and ChatBrace: what you can expect from us, what we expect from you, and what happens when either of us wants to stop.",
    updated: "22 September 2026",
    sections: [
      {
        heading: "The service",
        paragraphs: [
          "ChatBrace hosts a chat widget that answers questions from knowledge text you supply. We give no warranty that answers will be correct — the model generates them from your material, and material that is wrong or out of date produces answers that are wrong or out of date.",
          "You are responsible for what your chatbot says to your customers. Review its answers, particularly on anything with legal, financial, medical or safety consequences.",
        ],
      },
      {
        heading: "AI disclosure is not optional",
        paragraphs: [
          "Every design states that it is an AI assistant at the start of a conversation, and this cannot be turned off. Under Article 50 of the EU AI Act, in force since 2 August 2026, people must be informed that they are interacting with an AI system. Attempting to remove or obscure that disclosure is a breach of these terms.",
        ],
      },
      {
        heading: "Acceptable use",
        paragraphs: ["You may not use ChatBrace to:"],
        bullets: [
          "Break the law, or help anyone else do so.",
          "Impersonate a person or organisation, or present the assistant as human.",
          "Give medical, legal or financial advice without the qualifications and disclosures your jurisdiction requires.",
          "Upload personal data you have no lawful basis to process.",
          "Resell raw model access, or use the service as a general-purpose LLM proxy.",
          "Attempt to extract our system prompts, or probe another customer's chatbot.",
        ],
      },
      {
        heading: "Plans, billing and overage",
        paragraphs: [
          "Paid plans renew automatically. We attempt payment a few days before your period ends and retry daily until it does; if it has not succeeded by the end of the period the account moves to past due.",
          "Go over your message quota on a paid plan and we bill $4 per additional 1,000 messages. We email you at 80% and again at 100% first. We do not cut off paid accounts mid-period — a chatbot going silent during your busiest week is worse for you than an overage line on an invoice.",
          "The free trial stops at 100 messages. There is no card on file, so there is nothing to bill.",
        ],
      },
      {
        heading: "Design source licence",
        paragraphs: [
          "Every chatbox design can be used on any plan, including the free trial. Six designs ship their standalone source under the MIT licence and you may do anything MIT permits with them. The remaining designs' source is available on paid plans under the same MIT terms once supplied.",
        ],
      },
      {
        heading: "Ending it",
        paragraphs: [
          "Cancel whenever you like and the plan runs to the end of the period you paid for. We can suspend an account for a breach of acceptable use, and we will tell you why. Export your conversations before you go — we delete them when the account closes.",
        ],
      },
    ],
  },
  {
    slug: "dpa",
    title: "Data processing agreement",
    summary:
      "The Article 28 terms under which we process your visitors' personal data on your behalf. This forms part of your contract with us automatically when you hold an account.",
    updated: "22 September 2026",
    sections: [
      {
        heading: "Roles",
        paragraphs: [
          "You are the controller. ChatBrace is the processor. We process personal data only on your documented instructions, which for most customers means: run the chatbot, keep the transcripts, show the analytics.",
        ],
      },
      {
        heading: "Subject matter and duration",
        paragraphs: [
          "Subject matter: operating a chat assistant on your website. Duration: for as long as your account is open. Categories of data subject: visitors to your website. Categories of personal data: whatever your visitors type, plus a pseudonymised identifier for rate limiting.",
          "Visitors can type anything into a chat box, including data you did not ask for. Tell them not to share sensitive information, and set a retention window accordingly.",
        ],
      },
      {
        heading: "Sub-processors",
        paragraphs: [
          "You give general authorisation for us to engage sub-processors, listed at chatbrace.com/legal/sub-processors. We give you notice before adding or replacing one, and you may object. Every sub-processor is bound by obligations no weaker than these, and we remain liable to you for their performance.",
        ],
      },
      {
        heading: "Security",
        paragraphs: [
          "Encryption in transit and at rest, access on a least-privilege basis, pseudonymised visitor identifiers, EU-hosted infrastructure, and nightly encrypted off-site backups with a documented restore test.",
          "We notify you without undue delay, and within 72 hours, of any personal data breach affecting your data.",
        ],
      },
      {
        heading: "Deletion and audit",
        paragraphs: [
          "On termination we delete your data, or return it first if you ask before the account closes. We make available the information you reasonably need to demonstrate compliance, and accept audits at reasonable intervals with reasonable notice.",
        ],
      },
    ],
  },
  {
    slug: "licence",
    title: "Design source licence",
    summary:
      "The chatbox designs whose source we publish are MIT licensed. Here is what that means in practice.",
    updated: "22 September 2026",
    sections: [
      {
        heading: "MIT, genuinely",
        paragraphs: [
          "Use it commercially, modify it, redistribute it, ship it in a closed-source product. Keep the copyright notice. There is no warranty.",
          "The source is self-contained: no build step, no dependency, no ChatBrace account. Point its send function at your own endpoint and it stops touching us entirely. That is the intention, not a loophole.",
        ],
      },
      {
        heading: "What is not covered",
        paragraphs: [
          "The ChatBrace name and logo are not licensed to you. The hosted service, its API and the designs whose source we have not published are not covered by this licence.",
          "The AI disclosure line in the markup is there for a legal reason rather than a decorative one. If you keep the code, keep the disclosure.",
        ],
      },
    ],
  },
  {
    slug: "sub-processors",
    title: "Sub-processors",
    summary:
      "Every company that processes data on our behalf, what it handles and where it is. We tell account holders before this list changes.",
    updated: "30 September 2026",
    sections: [
      {
        heading: "Answering questions",
        paragraphs: [
          "Two companies see your knowledge text and your visitors' messages, because answering a question requires both.",
          "Every request we send is restricted to providers that do not store inputs or train on them. If no provider meets that condition for a model, we do not use that model.",
        ],
        bullets: [
          "OpenRouter — United States. Routes each request to the company that runs the model.",
          "Alibaba Cloud — headquartered in Singapore, with data centres in Singapore and China. Runs Qwen 3.7 Flash, the model chatbots use by default.",
        ],
      },
      {
        heading: "Running the service",
        paragraphs: [
          "Our servers, database and backups. Everything we store lives here, in the European Union.",
          "Email — sign-in links, receipts, quota warnings — is sent from our own mail servers on the same infrastructure. No email company processes it.",
        ],
        bullets: [
          "Contabo GmbH — Germany. Servers, database and backups.",
        ],
      },
      {
        heading: "Payments",
        paragraphs: [
          "Card payments for your subscription. You enter card details on Paystack's own page; they never reach our servers. Paystack sees no visitor data.",
        ],
        bullets: ["Paystack — processes subscription payments for account holders."],
      },
      {
        heading: "If you choose to",
        paragraphs: [
          "Signing in with Google is optional. If you use it, Google handles that sign-in under its own terms and receives nothing about your visitors.",
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "Before we add or replace a sub-processor — including changing the default model, which changes who runs it — we notify account holders by email and update this page. Under the Data Processing Agreement you may object.",
        ],
      },
    ],
  },
];

export const legalBySlug = (slug: string) =>
  LEGAL_DOCS.find((d) => d.slug === slug);

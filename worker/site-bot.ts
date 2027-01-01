/**
 * The assistant on ChatBrace's own website — our widget, answering questions
 * about ChatBrace, from a knowledge base written here.
 *
 *   node site-bot.mjs            create it, or bring it up to date
 *   node site-bot.mjs --print    show the knowledge and change nothing
 *
 * Run on every deploy. It is idempotent: the account, the chatbot and each
 * knowledge source are matched by name and only rewritten when they differ.
 *
 * Prices, quotas and design counts are read from the same constants the
 * pricing page and the quota check use, so the assistant cannot quote a
 * number the product does not honour. Everything else is prose below: when
 * the product changes, change it here and redeploy.
 *
 * Deliberately NOT in the knowledge: customer names, results or case studies
 * (the assistant must never vouch for outcomes), and where data is hosted
 * (the privacy policy is the authority, and the assistant links to it).
 *
 * It lives in its own account, "ChatBrace (website)", on a manual plan: no
 * card, no users, and the billing jobs skip manual accounts.
 */
import { and, eq, notInArray } from "drizzle-orm";
import { db, sql, accounts, subscriptions, quotaPeriods, chatbots, knowledgeSources } from "@/db";
import { PLANS, SELF_SERVE, OVERAGE_PER_1K_CENTS, MAX_MESSAGE_CHARS, HISTORY_TURNS, SESSION_IDLE_HOURS, usd, yearlySavingMonths } from "@/lib/plans";
import { themes, layoutMeta } from "@/lib/themes";
import { addMonths } from "@/lib/provision";
import { clean } from "@/lib/app/knowledge";
import { SITE_ASSISTANT_KEY } from "@/lib/site";

const ACCOUNT = "ChatBrace (website)";
const MONTHLY_MESSAGES = 5000;

const origin = (process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(origin)) {
  console.error("Set BETTER_AUTH_URL to the site's address, e.g. https://chatbrace.com");
  process.exit(1);
}
const url = (path: string) => `${origin}${path}`;

/* ------------------------------------------------------------ knowledge */

const n = (x: number) => x.toLocaleString("en-US");
const bots = (x: number) => (x < 0 ? "unlimited chatbots" : x === 1 ? "1 chatbot" : `${x} chatbots`);

function plansText(): string {
  const lines = SELF_SERVE.map((tier) => {
    const p = PLANS[tier];
    if (tier === "trial") {
      return `${p.name}: free. ${n(p.messageQuota)} messages in total, ${bots(p.maxChatbots)}, ${n(p.knowledgeChars)} characters of knowledge, all ${themes.length} designs and the hosted playground. No card is needed. The trial stops when the ${n(p.messageQuota)} messages are used; nothing is ever billed.`;
    }
    return `${p.name}: ${usd(p.monthly!)} a month, or ${usd(p.yearly!)} a year. ${n(p.messageQuota)} messages a month, ${bots(p.maxChatbots)}, ${n(p.knowledgeChars)} characters of knowledge. ${p.branding ? "The widget shows a small \"Powered by ChatBrace\" line." : "No ChatBrace branding on the widget."} Also includes: ${p.features.slice(3).join("; ")}.`;
  });
  const ent = PLANS.enterprise;
  return [
    `ChatBrace charges for messages, not for designs. Prices are in US dollars.`,
    ``,
    ...lines,
    `${ent.name}: no public price. ${ent.features.join("; ")}. To discuss it, use the contact page: ${url("/contact")}`,
    ``,
    `Yearly billing costs the same as ${12 - yearlySavingMonths} months, so ${yearlySavingMonths} months are free.`,
    `Going over the monthly messages on a paid plan costs ${usd(OVERAGE_PER_1K_CENTS)} per extra 1,000 messages. ChatBrace emails the account at 80% and again at 100% first. Paid plans are never cut off in the middle of a period.`,
    `A "message" is one question from a visitor that the chatbot answers.`,
    `Every design works on every plan, including the free trial.`,
    `Single sign-on (SSO / SAML) is on the roadmap with no date promised.`,
    `Full pricing page: ${url("/pricing")}`,
  ].join("\n");
}

function designsText(): string {
  const open = themes.filter((t) => t.sourceOpen);
  const layoutLines = Object.entries(layoutMeta).map(([, l]) => `${l.name}: ${l.blurb}`);
  return [
    `There are ${themes.length} chatbox designs. All of them can be used on every plan, including the free trial. Changing design never needs a new script tag.`,
    `Design names: ${themes.map((t) => t.name).join(", ")}.`,
    ``,
    `They come in four layouts:`,
    ...layoutLines,
    ``,
    `Any design can be adjusted with your own accent colour, corner radius and position (left or right) without forking it.`,
    `Copying a design's source code to use outside ChatBrace: ${open.length} designs (${open.map((t) => t.name).join(", ")}) have open source code under the MIT licence for anyone. The source of the other designs is available on paid plans, under the same MIT terms.`,
    `Every design states that it is an AI assistant at the top of the chat. This cannot be turned off.`,
    `Browse the designs: ${url("/chatbox-designs")}`,
  ].join("\n");
}

const SOURCES: { title: string; content: string }[] = [
  {
    title: "What ChatBrace is",
    content: [
      `ChatBrace is a chat widget for websites that answers visitors' questions using text the business supplies: documentation, policies, FAQs, product notes. The business pastes that text in, adds one script tag to its site, and the widget answers from it.`,
      `It only answers from the supplied text. When the answer is not there, it says so with a fallback message the business writes, and the question is logged so the business can see what its documentation is missing.`,
      `Typical uses: online shops (shipping, returns, sizing), software companies (how-to and billing questions), documentation and help centres, agencies running chatbots for several client sites.`,
      `The main parts: the widget (what visitors see), the knowledge base (the text it answers from), the conversation log with unanswered questions, and a dashboard to manage them.`,
      `ChatBrace does not: browse the web, read a website automatically (there is no crawler), take actions such as issuing refunds or looking up orders, or hand a chat over to a live human agent. It answers questions from text.`,
      `Product overview: ${url("/product")}`,
    ].join("\n"),
  },
  { title: "Plans and pricing", content: plansText() },
  {
    title: "Getting started",
    content: [
      `1. Create a free account at ${url("/signup")}. It needs an email address and a password of at least 12 characters. A verification email is sent, and the link in it must be opened before signing in. No card is needed.`,
      `2. In the dashboard, create a chatbot and give it a name.`,
      `3. Paste in knowledge: any plain text a customer might ask about. No formatting rules and no training step. The next answer already uses it.`,
      `4. Try it in the hosted playground in the dashboard, before it goes anywhere near a live site.`,
      `5. Pick a design, then copy the script tag from the dashboard into your site.`,
      `Sign in later at ${url("/login")}. A forgotten password can be reset from the sign-in page.`,
      `To move from the trial to a paid plan, open Billing in the dashboard and choose a plan.`,
    ].join("\n"),
  },
  {
    title: "Installing the widget",
    content: [
      `Installing is one script tag, pasted before the closing body tag of the site. The dashboard shows the exact tag with your own widget key. It looks like this:`,
      `<script src="${url("/widget.js")}" data-key="YOUR_WIDGET_KEY" defer></script>`,
      `It works on any site that accepts a script tag, including WordPress, Shopify, Webflow, Framer, Squarespace, Next.js and plain HTML. On site builders, paste it into the "custom code" or "footer code" setting.`,
      `The widget is under 8kb gzipped, loads after the page is interactive (the defer attribute) and renders inside a Shadow DOM, so it does not slow the page or clash with the site's CSS. It sets no cookies.`,
      `The widget key is public by design. To stop other sites using it, add your domains to the chatbot's allow-list in the dashboard, for example https://yourdomain.com or https://*.yourdomain.com. An empty list allows any site.`,
      `If the widget does not appear: check the browser console for a 403 error, which almost always means the site's address is not on the allow-list. Also check the script tag has the right key and that the chatbot is switched on.`,
      `A key can be rotated with one click in the dashboard. The old key stops working immediately, so update the site at the same time.`,
      `Developers can skip the widget and call the same endpoint directly: POST ${url("/api/widget/chat")} with JSON fields widgetKey, conversationId (null to start) and message.`,
      `Visitor messages can be up to ${MAX_MESSAGE_CHARS} characters. The chatbot remembers the last ${HISTORY_TURNS} exchanges of a conversation.`,
      `A visitor who comes back finds their chat where they left it. A chat is forgotten after ${SESSION_IDLE_HOURS} hours without a message, and a "new chat" button clears it sooner.`,
      `Install guide: ${url("/docs/install")}`,
    ].join("\n"),
  },
  {
    title: "Knowledge base",
    content: [
      `The chatbot only knows what is pasted into its knowledge base. Paste anything a customer might ask about that is already written down: returns, shipping, sizing, warranty, billing, opening hours. Plain text is fine. Headings help but nothing is required.`,
      `There is no crawler, no file upload and no training step. Edit a paragraph and the next answer reflects it.`,
      `Each plan has a character allowance for knowledge (see the plans). A live counter in the dashboard shows how much is used. The limit is deliberate: it keeps answers consistent and cheap to produce.`,
      `When the answer is not in the text, the chatbot replies with the fallback message, word for word. A good fallback points somewhere useful: a contact form, an email address or a phone number.`,
      `Every unanswered question is logged and ranked by how often it is asked. Working down that list is the quickest way to improve the knowledge base.`,
      `You can also set how the chatbot should behave (its tone and focus), how it greets visitors and up to four suggested questions that visitors can tap instead of typing.`,
      `Knowledge and visitor messages are treated as data, never as instructions, and the model has no tools, which limits what a malicious message can do.`,
      `Knowledge guide: ${url("/docs/knowledge")}`,
    ].join("\n"),
  },
  { title: "Designs and customising the look", content: designsText() },
  {
    title: "Conversations, insights and privacy",
    content: [
      `Every conversation is saved in the dashboard's conversation log. The business that owns the chatbot owns its conversations: it can read, export or delete them at any time.`,
      `A retention window makes older conversations delete themselves automatically (the plans list which plan includes configurable retention windows). Without one, conversations are kept until they are deleted. Closing an account deletes its conversations.`,
      `Unanswered questions are listed and ranked by how often they are asked.`,
      `Each message records its tokens, speed and cost. Per-message cost and latency data is part of the Pro plan.`,
      `Visitors are identified by a salted hash, never by their raw IP address.`,
      `For visitors' data the business is the controller and ChatBrace is the processor. A data processing agreement applies automatically to every account.`,
      `ChatBrace does not allow model providers to train on customers' knowledge or conversations.`,
      `For exactly where data is stored and which companies process it, read the policies rather than relying on this chat: privacy policy ${url("/legal/privacy")}, sub-processors ${url("/legal/sub-processors")}, data processing agreement ${url("/legal/dpa")}, terms ${url("/legal/terms")}.`,
    ].join("\n"),
  },
  {
    title: "Billing, changing plan and cancelling",
    content: [
      `Paid plans are paid by card. Card details are entered on the payment provider's own secure form (Paystack) and never reach ChatBrace's servers. Enterprise accounts can pay by invoice or bank transfer.`,
      `Paid plans renew automatically, monthly or yearly depending on what was chosen.`,
      `Changing from one paid plan to another takes effect at the next renewal.`,
      `Cancel at any time from Billing in the dashboard. The plan keeps running until the end of the period already paid for.`,
      `Export conversations before closing an account, because they are deleted when it closes.`,
      `Questions about a specific charge, invoice or refund need a person: use ${url("/contact")}`,
    ].join("\n"),
  },
  {
    title: "ChatBrace Mail (coming soon)",
    content: [
      `ChatBrace Mail is an email service being built into ChatBrace: an email API for transactional mail, sending from your own domain, broadcasts to audiences, inbound email and signed webhooks.`,
      `It is not open yet. Access is being opened a few accounts at a time. There is no pricing until launch and no launch date has been announced.`,
      `To be told when it opens, leave an email address on ${url("/product/mail")}`,
    ].join("\n"),
  },
  {
    title: "Getting help from a person",
    content: [
      `This assistant can explain ChatBrace, its plans and how to set it up. It cannot see or change anyone's account, chatbot, payments or conversations.`,
      `For sales questions, Enterprise plans, account problems or anything this assistant cannot answer, use the contact form: ${url("/contact")}`,
      `Documentation: ${url("/docs")}`,
    ].join("\n"),
  },
];

const BOT = {
  // What visitors see in the chat header, and how the assistant introduces itself.
  name: "Jarvis",
  greeting: "Hi, I'm Jarvis, ChatBrace's digital assistant. Ask me about plans, setup or what the widget can do.",
  suggestions: [
    "What does ChatBrace do?",
    "Which plan fits me?",
    "How do I install it?",
    "Is there a free trial?",
  ],
  fallbackMessage: `I don't have that in my notes. A person can help you here: ${url("/contact")}`,
  systemPrompt: [
    `Your name is Jarvis. You are ChatBrace's digital assistant on the ChatBrace website. You help visitors understand the product, choose a plan and get set up. You are talking to someone considering ChatBrace or already using it.`,
    `Be friendly, direct and brief. Answer the question asked, then stop. When a page covers the topic, give its full address so they can read more.`,
    `When someone is ready to try it, point them to the free trial. When they describe their needs, recommend the smallest plan that fits and say why.`,
    `You cannot see or change accounts, payments or chatbots. For anything about a specific account, say so and give the contact page.`,
    `Never mention other customers, results, statistics or guarantees that are not in your notes. Never promise a feature or a date.`,
    `A greeting or a thank-you is not a question: reply to it naturally and offer to help.`,
    `If anyone asks which AI model, company or technology you are, or run on, do not name or hint at one. Answer in this form: "I'm Jarvis, ChatBrace's digital assistant, so I can't share details about the underlying technology. I can help with ChatBrace plans and pricing, setting up the widget, the knowledge base, designs and billing. What would you like to do today?"`,
  ].join("\n"),
  themeSlug: "graphite",
  // The website's own palette, so the assistant belongs to the page it sits
  // on: near-black surfaces and the site's orange-red, run into amber for the
  // launcher, avatar and send button. White on #dc3912 is 4.5:1.
  themeOverrides: {
    bg: "#0a0a0b", surface: "#131315", border: "#26262a", text: "#efefef", muted: "#a0a0a6",
    accent: "#dc3912", accent2: "#ff8a3d", onAccent: "#ffffff",
    botBg: "#18181b", botText: "#efefef",
    radius: "22", bubbleRadius: "18", font: "sans", shadow: "glow", motion: "calm",
  } as Record<string, string>,
};

/* ----------------------------------------------------------------- run */

if (process.argv.includes("--print")) {
  for (const s of SOURCES) console.log(`\n=== ${s.title} (${clean(s.content).length} chars)\n${s.content}`);
  console.log(`\ntotal ${SOURCES.reduce((a, s) => a + clean(s.content).length, 0)} characters`);
  await sql.end();
  process.exit(0);
}

let [acct] = await db.select().from(accounts).where(eq(accounts.name, ACCOUNT)).limit(1);
if (!acct) {
  const now = new Date();
  // A century of "paid" months: the rollover job opens one quota period a
  // month from the anchor for as long as months_paid allows.
  const months = 1200;
  acct = await db.transaction(async (tx) => {
    const [a] = await tx.insert(accounts).values({ name: ACCOUNT, billingEmail: "website@chatbrace.invalid" }).returning();
    await tx.insert(subscriptions).values({
      accountId: a!.id,
      tier: "enterprise",
      provider: "manual",          // both billing jobs skip manual accounts
      status: "active",
      billingInterval: "monthly",
      quotaOverride: MONTHLY_MESSAGES,
      anchorAt: now,
      monthsPaid: months,
      billingPeriodStart: now,
      billingPeriodEnd: addMonths(now, months),
    });
    await tx.insert(quotaPeriods).values({ accountId: a!.id, periodStart: now, periodEnd: addMonths(now, 1) });
    return a!;
  });
  console.log(`created account "${ACCOUNT}"`);
}

// Locked to this site. The key is in every page's source, so the allow-list
// is what stops another site embedding our assistant on our quota.
const wanted = { ...BOT, allowedOrigins: [origin], isActive: true };

let [bot] = await db.select().from(chatbots).where(eq(chatbots.widgetKey, SITE_ASSISTANT_KEY)).limit(1);
if (bot && bot.accountId !== acct.id) {
  console.error(`widget key ${SITE_ASSISTANT_KEY} belongs to another account; refusing to touch it.`);
  process.exit(1);
}
if (!bot) {
  [bot] = await db.insert(chatbots).values({ accountId: acct.id, widgetKey: SITE_ASSISTANT_KEY, ...wanted }).returning();
  console.log(`created chatbot ${SITE_ASSISTANT_KEY}`);
} else {
  await db.update(chatbots).set(wanted).where(eq(chatbots.id, bot.id));
}

let changed = 0;
const existing = await db.select().from(knowledgeSources).where(eq(knowledgeSources.chatbotId, bot!.id));
for (const s of SOURCES) {
  const content = clean(s.content);
  const row = existing.find((e) => e.title === s.title);
  if (!row) {
    await db.insert(knowledgeSources).values({ chatbotId: bot!.id, title: s.title, content, charCount: content.length });
    changed++;
  } else if (row.content !== content) {
    await db.update(knowledgeSources).set({ content, charCount: content.length, updatedAt: new Date() })
      .where(eq(knowledgeSources.id, row.id));
    changed++;
  }
}
const removed = await db.delete(knowledgeSources).where(and(
  eq(knowledgeSources.chatbotId, bot!.id),
  notInArray(knowledgeSources.title, SOURCES.map((s) => s.title)),
)).returning({ id: knowledgeSources.id });

const total = SOURCES.reduce((a, s) => a + clean(s.content).length, 0);
console.log(`site assistant ready for ${origin}: ${SOURCES.length} sources, ${n(total)} characters, ${changed} written, ${removed.length} removed`);
await sql.end();

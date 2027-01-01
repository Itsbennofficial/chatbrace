import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, knowledgeSources } from "@/db";
import { requireSession } from "@/lib/session";
import { ownedChatbot } from "@/lib/app/chatbots";
import { themes } from "@/lib/themes";
import { site } from "@/lib/site";
import { BotSettings, InstallPanel } from "@/components/dash/bot-settings";
import { KnowledgeEditor } from "@/components/dash/knowledge-editor";
import { Playground } from "@/components/dash/playground";

export const metadata: Metadata = { title: "Chatbot", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function BotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const bot = await ownedChatbot(session, id);
  if (!bot) notFound();

  const sources = await db.select().from(knowledgeSources)
    .where(eq(knowledgeSources.chatbotId, bot.id))
    .orderBy(asc(knowledgeSources.id));

  const used = sources.reduce((n, s) => n + s.charCount, 0);

  return (
    <>
      <div className="dash__head">
        <div>
          <p className="d-card__l">
            <Link href="/dashboard" style={{ color: "var(--muted)" }}>Overview</Link> / {bot.name}
          </p>
          <h1>{bot.name}</h1>
        </div>
      </div>

      <div className="d-grid d-grid--2">
        <div className="d-grid">
          <BotSettings
            bot={{
              id: bot.id, name: bot.name, systemPrompt: bot.systemPrompt,
              fallbackMessage: bot.fallbackMessage, greeting: bot.greeting ?? "", suggestions: bot.suggestions, themeSlug: bot.themeSlug,
              allowedOrigins: bot.allowedOrigins, widgetKey: bot.widgetKey,
              isActive: bot.isActive,
            }}
            themes={themes.map((t) => ({ slug: t.slug, name: t.name }))}
          />
          <InstallPanel botId={bot.id} widgetKey={bot.widgetKey} origin={site.url} />
        </div>

        <div className="d-grid">
          <Playground
            chatbotId={bot.id}
            greeting={
              used === 0
                ? "I don't have any knowledge yet — add some on the left and ask me again."
                : "Ask me anything you'd expect a customer to ask."
            }
          />
          <KnowledgeEditor
            chatbotId={bot.id}
            initial={sources.map((s) => ({
              id: s.id, title: s.title, content: s.content, charCount: s.charCount,
            }))}
            used={used}
            cap={session.plan.knowledgeChars}
          />
        </div>
      </div>
    </>
  );
}

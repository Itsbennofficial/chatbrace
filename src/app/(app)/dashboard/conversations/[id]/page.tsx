import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { getConversation } from "@/lib/app/conversations";
import { DeleteConversation } from "@/components/dash/conversation-actions";

export const metadata: Metadata = { title: "Conversation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const when = (d: Date) =>
  d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" }) + " UTC";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const conv = await getConversation(session.accountId, id);
  if (!conv) notFound();

  // "Per-message cost and latency data" is a Pro feature on the pricing page.
  const showCost = session.tier === "pro" || session.tier === "enterprise";

  return (
    <>
      <div className="dash__head">
        <div>
          <p className="d-card__l">
            <Link href="/dashboard/conversations" style={{ color: "var(--muted)" }}>Conversations</Link> / {conv.botName}
          </p>
          <h1>{when(conv.startedAt)}</h1>
        </div>
      </div>

      {/* Solid surface, plain text: visitor messages are untrusted input and
          are only ever rendered as text, never as HTML. */}
      <div className="d-card">
        <div className="d-log">
          {conv.messages.map((m) => (
            <div key={m.id} className={`d-log__m d-log__m--${m.role === "user" ? "u" : "b"}`}>
              <p className="d-log__meta">
                {m.role === "user" ? "Visitor" : "Chatbot"} · {when(m.createdAt)}
                {showCost && m.role === "assistant" && m.costUsd !== null &&
                  ` · $${m.costUsd.toFixed(6)} · ${m.latencyMs ?? "?"} ms · ${m.cachedTokens ?? 0}/${m.tokensIn ?? 0} cached`}
              </p>
              <p className="d-log__t">{m.content}</p>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: "1rem" }}>
        <DeleteConversation id={conv.id} />
      </div>
    </>
  );
}

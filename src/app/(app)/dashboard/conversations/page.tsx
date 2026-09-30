import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/session";
import { listConversations, unansweredQuestions } from "@/lib/app/conversations";

export const metadata: Metadata = { title: "Conversations", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const when = (d: Date) =>
  d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

export default async function ConversationsPage({
  searchParams,
}: { searchParams: Promise<{ view?: string; before?: string }> }) {
  const session = await requireSession();
  const { view, before } = await searchParams;
  const unanswered = view === "unanswered";
  const beforeDate = before ? new Date(before) : undefined;

  const rows = unanswered
    ? []
    : await listConversations(session.accountId, {
        before: beforeDate && !isNaN(+beforeDate) ? beforeDate : undefined,
        limit: 50,
      });
  const questions = unanswered ? await unansweredQuestions(session.accountId) : [];

  return (
    <>
      <div className="dash__head">
        <div>
          <p className="d-card__l">{session.accountName}</p>
          <h1>Conversations</h1>
        </div>
        <a className="btn btn--ghost" href="/api/app/conversations/export">Export all (JSON)</a>
      </div>

      <nav className="d-tabs" aria-label="Conversation views">
        <Link href="/dashboard/conversations" aria-current={!unanswered ? "page" : undefined}>All</Link>
        <Link href="/dashboard/conversations?view=unanswered" aria-current={unanswered ? "page" : undefined}>
          Unanswered questions
        </Link>
      </nav>

      <div className="d-card">
        {unanswered ? (
          questions.length === 0 ? (
            <p className="d-empty">
              Nothing unanswered. When a visitor asks something your knowledge
              doesn&apos;t cover, the question appears here — it&apos;s the best list
              there is of what to add next.
            </p>
          ) : (
            <>
              <p className="d-note">
                Questions your chatbots couldn&apos;t answer from their knowledge, most-asked
                first. Add the answers to the knowledge base and they stop appearing.
              </p>
              <div className="d-tablewrap">
                <table className="d-table">
                  <thead><tr><th>Question</th><th>Times</th><th>Chatbot</th><th>Last asked</th></tr></thead>
                  <tbody>
                    {questions.map((q, i) => (
                      <tr key={i}>
                        <td><Link href={`/dashboard/conversations/${q.conversationId}`}>{q.question}</Link></td>
                        <td>{q.times}</td>
                        <td>{q.botName}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{when(q.askedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : rows.length === 0 ? (
          <p className="d-empty">
            {before ? "No older conversations." : "No conversations yet. Once your widget is live, every chat lands here."}
          </p>
        ) : (
          <>
            <div className="d-tablewrap">
              <table className="d-table">
                <thead><tr><th>Last message</th><th>Chatbot</th><th>Messages</th><th></th></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <Link href={`/dashboard/conversations/${c.id}`}>{when(c.lastMessageAt)}</Link>
                      </td>
                      <td>{c.botName}</td>
                      <td>{c.messageCount}</td>
                      <td>{c.wasUnanswered && <span className="d-tag">Unanswered</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 50 && (
              <p style={{ marginTop: "1rem" }}>
                <Link className="btn btn--ghost"
                  href={`/dashboard/conversations?before=${encodeURIComponent(rows.at(-1)!.lastMessageAt.toISOString())}`}>
                  Older
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}

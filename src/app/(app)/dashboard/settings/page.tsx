import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db, accounts } from "@/db";
import { requireSession } from "@/lib/session";
import { AccountForm, DeleteAccount } from "@/components/dash/account-settings";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await requireSession();
  const [account] = await db.select().from(accounts).where(eq(accounts.id, session.accountId)).limit(1);

  return (
    <>
      <div className="dash__head">
        <div>
          <p className="d-card__l">{session.accountName}</p>
          <h1>Settings</h1>
        </div>
      </div>

      <div className="d-grid d-grid--2">
        <AccountForm
          name={account!.name}
          billingEmail={account!.billingEmail}
          retentionDays={account!.retentionDays}
        />
        <div className="d-grid">
          <div className="d-card">
            <h2>Your data</h2>
            <p className="d-note" style={{ margin: ".5rem 0 1rem" }}>
              Every conversation and message, as JSON. Yours to keep whenever you like.
            </p>
            <a className="btn btn--ghost" href="/api/app/conversations/export">Export conversations</a>
          </div>
          <DeleteAccount name={account!.name} />
        </div>
      </div>
    </>
  );
}

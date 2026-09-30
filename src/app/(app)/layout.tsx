import { redirect } from "next/navigation";
import { requireSession, AuthError } from "@/lib/session";
import { DashNav } from "@/components/dash/dash-nav";
import { isAdminEmail } from "@/lib/admin";

/**
 * The gate for every dashboard page.
 *
 * A server component, not a proxy. `proxy.ts` would be a second place
 * where auth is decided, and the two drift; worse, a `middleware.ts` in
 * Next 16 is silently ignored at build time and takes its logic with it.
 * The API routes enforce the same thing independently through
 * requireSession(), so a page that renders is never the only check.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let session;
  try {
    session = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.status === 401) redirect("/login?next=/dashboard");
    throw err;
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/site/assets/css/app.css" />
      <div className="dash">
        <DashNav email={session.email} isAdmin={isAdminEmail(session.email)} />
        <div className="dash__body">
          <div className="dash__wrap">{children}</div>
        </div>
      </div>
    </>
  );
}

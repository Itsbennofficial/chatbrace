import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin";
import { DashNav } from "@/components/dash/dash-nav";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/site/assets/css/app.css" />
      <div className="dash">
        <DashNav email={session.email} isAdmin />
        <div className="dash__body"><div className="dash__wrap dash__wrap--wide">{children}</div></div>
      </div>
    </>
  );
}

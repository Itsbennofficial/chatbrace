"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

const LINKS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/conversations", label: "Conversations" },
  { href: "/dashboard/mail", label: "Mail" },
  { href: "/dashboard/billing", label: "Billing" },
  { href: "/dashboard/settings", label: "Settings" },
  { href: "/docs/install", label: "Docs" },
];

export function DashNav({ email, isAdmin = false }: { email: string; isAdmin?: boolean }) {
  const path = usePathname();
  const router = useRouter();

  return (
    <header className="dash__top">
      <Link href="/dashboard" className="dash__brand">
        <svg aria-hidden="true"><use href="#mark" /></svg>
        <b>ChatBrace</b>
      </Link>

      <nav className="dash__links" aria-label="Dashboard">
        {(isAdmin ? [...LINKS, { href: "/admin", label: "Admin" }] : LINKS).map((l) => (
          <Link
            key={l.href} href={l.href} className="dash__link"
            aria-current={path === l.href ? "page" : undefined}
          >
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="dash__who">
        <span className="dash__email">{email}</span>
        <button
          type="button" className="btn btn--ghost"
          onClick={async () => {
            await authClient.signOut();
            router.push("/");
            router.refresh();
          }}
        >
          Sign out
        </button>
      </div>
    </header>
  );
}

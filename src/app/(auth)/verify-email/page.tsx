import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage() {
  return (
    <AuthShell
      eyebrow="One more step"
      title="Check your inbox."
      lead="The trial runs on the real model, so we confirm the address before it starts. Open the link and the dashboard is yours."
      aside={false}
    >
      <p className="small muted auth__fields">
        Wrong address, or nothing arrived?{" "}
        <Link href="/login" style={{ color: "var(--accent)" }}>Sign in</Link> and
        we&apos;ll offer to send it again.
      </p>
    </AuthShell>
  );
}

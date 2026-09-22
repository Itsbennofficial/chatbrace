import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthShell, AuthAlt } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Log in",
  description: "Sign in to your ChatBrace dashboard.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  const google = Boolean(process.env.GOOGLE_CLIENT_ID);
  return (
    <AuthShell
      eyebrow="Log in"
      title="Welcome back."
      lead="Your chatbots, knowledge and usage are where you left them."
      footer={<AuthAlt>New here? <Link href="/signup">Start free</Link></AuthAlt>}
    >
      <Suspense fallback={<div className="auth__fields" />}>
        <LoginForm google={google} />
      </Suspense>
    </AuthShell>
  );
}

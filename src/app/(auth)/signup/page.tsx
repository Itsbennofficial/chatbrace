import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthShell, AuthAlt } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Start free",
  description:
    "A hundred messages on the real model, no card, and a playground to try it in before you touch your own markup.",
  alternates: { canonical: "/signup" },
};

export default function SignupPage() {
  const google = Boolean(process.env.GOOGLE_CLIENT_ID);
  return (
    <AuthShell
      eyebrow="Sign up"
      title="Start free."
      lead="A hundred messages on the real model, no card, and a playground to try it in before you touch your own markup."
      footer={
        <>
          <p className="small muted auth__note">
            Confirm your email, then your widget key and API access appear in the
            dashboard. The free trial takes no card.
          </p>
          <AuthAlt>Already have an account? <Link href="/login">Log in</Link></AuthAlt>
        </>
      }
    >
      <Suspense fallback={<div className="auth__fields" />}>
        <SignupForm google={google} />
      </Suspense>
    </AuthShell>
  );
}

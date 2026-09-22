import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/reset-forms";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      eyebrow="Password"
      title="Pick a new one."
      lead="Twelve characters or more. Every other session stays signed in unless you sign them out from the dashboard."
      aside={false}
    >
      <Suspense fallback={<div className="auth__fields" />}>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}

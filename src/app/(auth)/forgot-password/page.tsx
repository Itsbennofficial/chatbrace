import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/reset-forms";

export const metadata: Metadata = {
  title: "Reset your password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Password"
      title="Reset it."
      lead="Give us the address on the account and we'll send a link."
      aside={false}
    >
      <Suspense fallback={<div className="auth__fields" />}>
        <ForgotForm />
      </Suspense>
    </AuthShell>
  );
}

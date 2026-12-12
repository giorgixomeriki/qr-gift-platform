import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaChallengeForm } from "@/components/auth/mfa-forms";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getRecoveryStepUp } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

/**
 * Role-agnostic (admin and partner share the same Supabase Auth user table) —
 * reached only via /auth/confirm after a real recovery session is
 * established. Outside the (admin)/(partner) route groups on purpose: this
 * page needs neither layout's chrome.
 *
 * An admin with MFA arrives here at aal1 (the email link proves the mailbox
 * only), and Supabase refuses the password change until the session is aal2.
 * So that admin first enters a code from their authenticator; then the same
 * page shows the new-password form.
 */
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const stepUp = error === "invalid" ? null : await getRecoveryStepUp();

  if (stepUp) {
    const [t, locale] = await Promise.all([getTranslations("auth"), getLocale()]);
    const options = stepUp.factors.map((f) => ({
      id: f.id,
      label: t("mfa.addedOn", { date: new Date(f.createdAt).toLocaleDateString(locale === "ka" ? "ka-GE" : "en-GB") }),
    }));
    return (
      <AuthShell area={t("areaAdmin")}>
        <MfaChallengeForm factors={options} doneHref="/reset-password?role=admin" purpose="recovery" />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}

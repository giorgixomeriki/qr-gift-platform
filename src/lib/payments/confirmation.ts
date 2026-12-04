import "server-only";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { withEditableGreeting } from "@/db/client";
import { checkoutConsents, greetings, legalTexts, orders } from "@/db/schema";
import { parsePolicyText } from "@/lib/legal/versions";
import { isOriginalSender } from "@/lib/greetings/recipient";
import { greetingAvailableUntil } from "@/lib/greetings/availability";
import { checkoutSeller } from "@/lib/merchant/info";
import { getMerchantInfo } from "@/lib/merchant/server";
import { consentTextSha256 } from "./checkout";
import { renderConfirmationHtml, type ConfirmationData } from "./confirmation-html";
import kaMessages from "@/messages/ka.json";
import enMessages from "@/messages/en.json";

/**
 * The buyer's copy of the contract and payment (a durable record they can
 * save or print): order reference, amount, payment time, activation and
 * opening time, the policies' effective date and the two consent sentences
 * exactly as accepted. Built on request from the records that already exist
 * (orders, checkout_consents, greetings) — nothing new is stored.
 *
 * Only the original sender gets it: the same edit-token cookie that shows the
 * "sent by you" note. Anyone else gets null (→ 404, nothing revealed).
 */
export async function loadPurchaseConfirmation(greetingId: string, editToken: string | undefined): Promise<ConfirmationData | null> {
  if (!(await isOriginalSender(greetingId, editToken))) return null;
  return withEditableGreeting(greetingId, async (tx) => {
    const [g] = await tx
      .select({ activatedAt: greetings.activatedAt, unlockAt: greetings.unlockAt, unlockTimeZone: greetings.unlockTimeZone })
      .from(greetings)
      .where(eq(greetings.id, greetingId))
      .limit(1);
    if (!g?.activatedAt) return null;
    const [order] = await tx
      .select({ id: orders.id, currency: orders.currency, amountMinor: orders.grossAmountMinor, paidAt: orders.paidAt, status: orders.status })
      .from(orders)
      .where(and(eq(orders.greetingId, greetingId), isNotNull(orders.paidAt)))
      .orderBy(desc(orders.paidAt))
      .limit(1);
    if (!order?.paidAt) return null;
    const [consent] = await tx
      .select({
        acceptedAt: checkoutConsents.acceptedAt,
        locale: checkoutConsents.locale,
        sha: checkoutConsents.consentTextSha256,
        effective: checkoutConsents.policiesEffectiveDate,
        legalVersion: checkoutConsents.legalVersion,
        termsSha: checkoutConsents.termsSha256,
        privacySha: checkoutConsents.privacySha256,
        refundsSha: checkoutConsents.refundsSha256,
      })
      .from(checkoutConsents)
      .where(eq(checkoutConsents.orderId, order.id))
      .orderBy(desc(checkoutConsents.acceptedAt))
      .limit(1);
    const consentLocale = consent?.locale === "en" ? "en" : "ka";
    // The exact texts this consent cites, from the immutable store (migrations/0036): what the buyer accepted,
    // whatever the copy says today.
    const cited = consent ? [consent.sha, consent.termsSha, consent.privacySha, consent.refundsSha].filter((h): h is string => !!h) : [];
    const stored = new Map(
      cited.length
        ? (await tx.select({ sha256: legalTexts.sha256, content: legalTexts.content }).from(legalTexts).where(inArray(legalTexts.sha256, cited))).map((r) => [r.sha256, r.content])
        : [],
    );
    const storedConsent = consent ? stored.get(consent.sha) : undefined;
    const storedDoc = (sha: string | null | undefined) => {
      const content = sha ? stored.get(sha) : undefined;
      if (!content) return null;
      const p = parsePolicyText(content);
      return { title: p.title, sections: p.sections.map((sec) => ({ title: sec.title.replace(/^\d+\.\s*/, ""), lines: sec.lines })) };
    };
    const acceptedDocs = consent?.termsSha && consent.refundsSha ? [storedDoc(consent.termsSha), storedDoc(consent.refundsSha)] : null;
    const legal = (consentLocale === "en" ? enMessages : kaMessages).wizard.checkout.legal;
    const info = getMerchantInfo();
    const seller = checkoutSeller(info, consentLocale);
    return {
      orderId: order.id,
      orderStatus: order.status,
      amountMinor: order.amountMinor,
      currency: order.currency,
      paidAt: order.paidAt,
      activatedAt: g.activatedAt,
      availableUntil: greetingAvailableUntil(g.activatedAt),
      unlockAt: g.unlockAt,
      unlockTimeZone: g.unlockTimeZone,
      consent: consent
        ? {
            acceptedAt: consent.acceptedAt,
            locale: consentLocale,
            policiesEffectiveDate: consent.effective,
            sha256: consent.sha,
            // The sentences exactly as accepted: from the immutable store, else (store not reachable) the
            // current copy only when the recorded hash proves it is the same text.
            statements: storedConsent ? storedConsent.split("\n") : consent.sha === consentTextSha256(consentLocale) ? [legal.consent, legal.activationConsent] : null,
            documentVersions:
              consent.legalVersion && consent.termsSha && consent.privacySha && consent.refundsSha
                ? { legalVersion: consent.legalVersion, terms: consent.termsSha, privacy: consent.privacySha, refunds: consent.refundsSha }
                : null,
          }
        : null,
      seller,
      // Only the version the buyer accepted: the stored texts it cites (since 0036). A consent without
      // document hashes (before 0036) shows no document text: the current copy may differ from what was
      // accepted even under the same effective date (the 2026-12 amendments did), and must never be
      // presented as accepted. Those buyers keep their exact consent sentences, time, date and hash.
      documents: acceptedDocs && acceptedDocs.every((d) => d !== null) ? (acceptedDocs as NonNullable<(typeof acceptedDocs)[number]>[]) : undefined,
    };
  });
}

export { renderConfirmationHtml };

import type { ReactNode } from "react";
import { publicPageMetadata } from "@/lib/site/seo";
import { getTranslations } from "next-intl/server";
import { effectiveDateOf, resolveMerchantToken, type LegalPolicy } from "@/lib/merchant/info";
import { analyseSections, publishableSections, sectionsSchema } from "@/lib/site/document";
import { legalPackageInEffect } from "@/lib/site/legal-readiness";
import { getSiteContext } from "./context";
import { Inline } from "./inline";
import { PageHeader } from "./page-header";
import { SiteDocument } from "./document";

export type DocumentNamespace = "about" | "service" | "pricing" | "contact" | "refunds" | "privacy" | "terms";
type Namespace = DocumentNamespace;

/** Pages whose text is a policy that takes effect on a date (LEGAL_EFFECTIVE_DATE). */
const POLICIES: Namespace[] = ["refunds", "privacy", "terms"];

/**
 * A complete long-form information page: header, draft status, document.
 * The draft banner is computed, not configured: the page is a draft while
 * its copy holds any review/decision marker, or references a merchant
 * detail that is not set, or (for policies) has no effective date.
 */
export async function DocumentPage({
  namespace,
  intro,
  withPrice = false,
  introUses = [],
}: {
  namespace: Namespace;
  intro?: ReactNode;
  withPrice?: boolean;
  /** Inline strings the intro renders (e.g. merchant tokens), so they count towards the draft status. */
  introUses?: string[];
}) {
  const t = await getTranslations(namespace);
  const ts = await getTranslations("site");
  const ctx = await getSiteContext({ withPrice });
  const sections = sectionsSchema.parse(t.raw("sections"));
  const lead = t.raw("lead") as string;
  const analysis = analyseSections(sections, [lead, ...introUses]);

  const unpublished = analysis.merchantTokens.filter((tok) => resolveMerchantToken(ctx.merchant, tok, ctx.locale).value === null);
  const isPolicy = POLICIES.includes(namespace);
  // Each policy has its own effective date (LEGAL_EFFECTIVE_DATE_<POLICY>, else LEGAL_EFFECTIVE_DATE).
  const effectiveDate = isPolicy ? effectiveDateOf(ctx.merchant, namespace as LegalPolicy) : ctx.merchant.values.legalEffectiveDate;
  const markers = analysis.reviews + analysis.decisions.length;
  const isDraft = markers > 0 || unpublished.length > 0 || (isPolicy && !effectiveDate);

  // A policy always states whether it is in effect — "Not yet in effect" until it is published with an
  // effective date, so a page without its internal notes never reads as an operative policy (audit UX-01/UX-011).
  // "In effect" is the same answer real-money checkout uses (lib/site/legal-readiness.ts): every policy in
  // every language final, every merchant detail set, and the effective date reached. Fail-closed.
  const status = isPolicy
    ? effectiveDate && !isDraft && legalPackageInEffect(ctx.merchant)
      ? ts("status.effectiveFrom", { date: formatEffectiveDate(effectiveDate, ctx.locale) })
      : ts("status.notYetEffective")
    : undefined;
  // The public page shows only what is confirmed and set: review/decision notes and passages naming an unset
  // merchant detail are left out (lib/site/document.ts publishableSections); review mode shows everything.
  const shown = ctx.review ? sections : publishableSections(sections, (tok) => resolveMerchantToken(ctx.merchant, tok, ctx.locale).value !== null);

  return (
    <>
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        lead={<Inline text={lead} ctx={ctx} />}
        status={status}
        draft={isDraft && ctx.review ? { title: ts("status.draftTitle"), body: isPolicy ? ts("status.draftPolicyBody") : ts("status.draftPageBody") } : undefined}
      />
      {intro && <div className="pt-10">{intro}</div>}
      <div className="pt-12">
        <SiteDocument
          sections={shown}
          ctx={ctx}
          numbered={isPolicy}
          labels={{ onThisPage: ts("status.onThisPage"), review: ts("status.review"), decision: ts("status.decision") }}
        />
      </div>
    </>
  );
}

function formatEffectiveDate(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === "ka" ? "ka-GE" : "en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${isoDate}T00:00:00Z`));
}

const NAMESPACE_PATH: Record<Namespace, string> = {
  about: "/about",
  service: "/how-it-works",
  pricing: "/pricing",
  contact: "/contact",
  refunds: "/delivery-and-refunds",
  privacy: "/privacy",
  terms: "/terms",
};

/** Title, description, canonical + hreflang and sharing cards for a page's <head> (lib/site/seo.ts). */
export async function documentMetadata(namespace: Namespace) {
  const t = await getTranslations(namespace);
  return publicPageMetadata({ path: NAMESPACE_PATH[namespace], title: t("metaTitle"), description: t("metaDescription") });
}

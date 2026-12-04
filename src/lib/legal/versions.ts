import "server-only";
import { createHash } from "node:crypto";
import { parseInline, type InlineNode } from "@/lib/site/inline";
import { publishableSections, sectionsSchema, type Block, type Section } from "@/lib/site/document";
import { getProductFacts } from "@/lib/site/facts";
import { effectiveDateOf, resolveMerchantToken, type MerchantInfo } from "@/lib/merchant/info";
import kaSite from "@/messages/site/ka.json";
import enSite from "@/messages/site/en.json";
import kaMessages from "@/messages/ka.json";
import enMessages from "@/messages/en.json";

/**
 * Immutable legal versioning (legal review 2026-12-04, R2/R3).
 *
 * Every legal text a buyer is bound by is reduced to one canonical plain-text
 * form and hashed (SHA-256 of its UTF-8 bytes):
 *   - consent  the two checkout sentences, newline-joined (unchanged formula
 *              since 868e08d, so existing consent hashes stay valid);
 *   - terms / privacy / refunds  the policy exactly as the public page shows
 *              it: title, effective date, lead and every publishable section
 *              with merchant details and product facts filled in (the same
 *              gates as components/site/document-page.tsx), numbered as on the
 *              page. Review/decision notes and passages naming an unset
 *              merchant detail are left out, as on the page.
 * The texts go to legal_texts (append-only, hash checked by the database) and
 * the consent row cites them, so the exact wording behind every payment can
 * be shown again whatever the copy says later.
 */

export type LegalLocale = "ka" | "en";
export type PolicyKind = "terms" | "privacy" | "refunds";
export type LegalKind = "consent" | PolicyKind;
export type LegalText = { kind: LegalKind; locale: LegalLocale; content: string; sha256: string };

export const POLICY_KINDS: readonly PolicyKind[] = ["terms", "privacy", "refunds"];
export const LEGAL_LOCALES: readonly LegalLocale[] = ["ka", "en"];

type SitePolicy = { title: string; lead?: string; sections: unknown };
type SiteCopy = Record<string, unknown>;
const SITE: Record<LegalLocale, SiteCopy> = { ka: kaSite as SiteCopy, en: enSite as SiteCopy };
type CheckoutLegal = { consent: string; activationConsent: string };
const CHECKOUT_LEGAL: Record<LegalLocale, CheckoutLegal> = {
  ka: kaMessages.wizard.checkout.legal,
  en: enMessages.wizard.checkout.legal,
};

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** The two checkout consent sentences, newline-joined: what checkout_consents.consent_text_sha256 hashes. */
export function consentText(locale: LegalLocale, legal: Record<LegalLocale, CheckoutLegal> = CHECKOUT_LEGAL): string {
  return `${legal[locale].consent}\n${legal[locale].activationConsent}`;
}

type FlattenCtx = { info: MerchantInfo; locale: LegalLocale; facts: Record<string, string> };

/** Inline copy → plain text: links keep their label (plus target when it differs), tokens are filled in. */
export function flattenInline(nodes: InlineNode[], ctx: FlattenCtx): string {
  return nodes
    .map((n) => {
      switch (n.kind) {
        case "text":
          return n.text;
        case "bold":
          return flattenInline(n.children, ctx);
        case "link": {
          const label = flattenInline(n.children, ctx);
          const href = n.href.startsWith("/") ? `qrapp.ge${n.href}` : n.href.replace(/^mailto:|^tel:/, "");
          return label.includes(href) ? label : `${label} (${href})`;
        }
        case "merchant":
          return resolveMerchantToken(ctx.info, n.name, ctx.locale).value ?? "—";
        case "fact":
          return ctx.facts[n.name] ?? "";
        case "price":
          return "";
      }
    })
    .join("");
}

function blockLines(b: Block, text: (s: string) => string): string[] {
  switch (b.type) {
    case "p":
      return [text(b.text)];
    case "list":
      return b.items.map((i, n) => `${b.ordered ? `${n + 1}.` : "•"} ${text(i)}`);
    case "callout":
      return [b.title ? `${text(b.title)}: ${text(b.text)}` : text(b.text)];
    case "table":
      return b.rows.map((r) => r.map((c, n) => `${text(b.head[n] ?? "")}: ${text(c)}`).join("; "));
    case "review":
    case "decision":
      return [];
  }
}

/**
 * Canonical text of a policy as published (format parsed back by parsePolicyText):
 *   # <title>
 *   effective: <YYYY-MM-DD | none>
 *   <lead>
 *   ## <n>. <section title>
 *   <one line per paragraph / list item / table row>
 */
export function policyText(kind: PolicyKind, locale: LegalLocale, info: MerchantInfo, copy: Record<LegalLocale, SiteCopy> = SITE): string {
  const doc = copy[locale]?.[kind] as SitePolicy | undefined;
  if (!doc) throw new Error(`policy copy missing: ${kind}/${locale}`);
  const ctx: FlattenCtx = { info, locale, facts: getProductFacts() as Record<string, string> };
  const text = (s: string) => flattenInline(parseInline(s), ctx);
  const isSet = (tok: Parameters<typeof resolveMerchantToken>[1]) => resolveMerchantToken(info, tok, locale).value !== null;
  const sections: Section[] = publishableSections(sectionsSchema.parse(doc.sections), isSet);
  const lines = [`# ${text(doc.title)}`, `effective: ${effectiveDateOf(info, kind) ?? "none"}`];
  if (doc.lead) lines.push(text(doc.lead));
  sections.forEach((s, i) => {
    lines.push(`## ${i + 1}. ${text(s.title)}`);
    for (const b of s.blocks) lines.push(...blockLines(b, text));
  });
  return lines.join("\n");
}

export type ParsedPolicy = { title: string; effective: string | null; lead: string | null; sections: { title: string; lines: string[] }[] };

/** Reads a stored canonical policy text back into sections (for the purchase confirmation). */
export function parsePolicyText(content: string): ParsedPolicy {
  const lines = content.split("\n");
  const title = (lines.shift() ?? "").replace(/^# /, "");
  const eff = (lines.shift() ?? "").replace(/^effective: /, "");
  const out: ParsedPolicy = { title, effective: eff === "none" ? null : eff, lead: null, sections: [] };
  for (const line of lines) {
    if (line.startsWith("## ")) out.sections.push({ title: line.slice(3), lines: [] });
    else if (out.sections.length) out.sections[out.sections.length - 1]!.lines.push(line);
    else out.lead = out.lead === null ? line : `${out.lead}\n${line}`;
  }
  return out;
}

function entry(kind: LegalKind, locale: LegalLocale, content: string): LegalText {
  return { kind, locale, content, sha256: sha256Hex(content) };
}

/** Every legal text in force now (both languages): 3 policies + the consent sentences. */
export function currentLegalTexts(info: MerchantInfo): LegalText[] {
  return LEGAL_LOCALES.flatMap((locale) => [
    ...POLICY_KINDS.map((kind) => entry(kind, locale, policyText(kind, locale, info))),
    entry("consent", locale, consentText(locale)),
  ]);
}

/** One hash for the whole package: every (kind, locale, sha256), sorted. Changes when any text or the date changes. */
export function legalPackageVersion(texts: LegalText[]): string {
  return sha256Hex(
    texts
      .map((t) => `${t.kind}:${t.locale}:${t.sha256}`)
      .sort()
      .join("\n"),
  );
}

export type ConsentEvidence = {
  texts: LegalText[];
  consentSha256: string;
  termsSha256: string;
  privacySha256: string;
  refundsSha256: string;
  legalVersion: string;
};

/** What a consent row records for a buyer in this language, and the texts that must be stored with it. */
export function consentEvidence(info: MerchantInfo, locale: LegalLocale): ConsentEvidence {
  const texts = currentLegalTexts(info);
  const pick = (kind: LegalKind) => texts.find((t) => t.kind === kind && t.locale === locale)!.sha256;
  return {
    texts,
    consentSha256: pick("consent"),
    termsSha256: pick("terms"),
    privacySha256: pick("privacy"),
    refundsSha256: pick("refunds"),
    legalVersion: legalPackageVersion(texts),
  };
}

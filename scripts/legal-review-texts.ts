import Module from "node:module";
import { writeFileSync } from "node:fs";

// Same server-only shim as the verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

/**
 * Owner review copy of the legal texts exactly as lib/legal/versions.ts renders (and hashes) them.
 *   tsx scripts/legal-review-texts.ts <T0> <out.md>
 * Merchant details are rendered from neutral placeholder values and then labelled, so the file never
 * holds real company or contact details; the production text has the real values from Render env.
 */
const [t0, out, t14Arg] = process.argv.slice(2);
if (!t0 || !out) throw new Error("usage: legal-review-texts.ts <T0 YYYY-MM-DD> <out.md> [T14, default T0 + 15]");
const { addCalendarDays, PRIVACY_NOTICE_MIN_DAYS } = require("../src/lib/merchant/info") as typeof import("../src/lib/merchant/info");
const t14 = t14Arg ?? addCalendarDays(t0, PRIVACY_NOTICE_MIN_DAYS);
const V = require("../src/lib/legal/versions") as typeof import("../src/lib/legal/versions");
const { loadMerchantInfo } = require("../src/lib/merchant/info") as typeof import("../src/lib/merchant/info");

const PLACEHOLDER: [string, string, string][] = [
  ["MERCHANT_LEGAL_NAME_KA", "ი/მ ტესტი", "‹სამართლებრივი სახელი›"],
  ["MERCHANT_LEGAL_NAME_EN", "IE Test", "‹legal name›"],
  ["MERCHANT_ID_CODE", "01234567890", "‹საიდენტიფიკაციო კოდი›"],
  ["MERCHANT_LEGAL_ADDRESS_KA", "თბილისი, ტესტის ქ. 1", "‹იურიდიული მისამართი›"],
  ["MERCHANT_LEGAL_ADDRESS_EN", "1 Test St, Tbilisi", "‹legal address›"],
  ["MERCHANT_ACTUAL_ADDRESS_KA", "თბილისი, ტესტის ქ. 2", "‹ფაქტობრივი მისამართი›"],
  ["MERCHANT_ACTUAL_ADDRESS_EN", "2 Test St, Tbilisi", "‹contact address›"],
  ["MERCHANT_SUPPORT_EMAIL", "support@verify.test", "‹ელფოსტა›"],
  ["MERCHANT_PHONE", "+995555000000", "‹ტელეფონი›"],
  ["MERCHANT_SUPPORT_HOURS_KA", "ორშ–პარ, 10:00–18:00", "‹სამუშაო საათები›"],
  ["MERCHANT_SUPPORT_HOURS_EN", "Mon–Fri, 10:00–18:00", "‹support hours›"],
];
const env: Record<string, string> = {
  MERCHANT_ENTITY_TYPE: "IE",
  MERCHANT_PUBLISH_ID_CODE: "owner-approved",
  MERCHANT_PUBLISH_LEGAL_ADDRESS: "owner-approved",
  LEGAL_EFFECTIVE_DATE: t0,
  LEGAL_PRIVACY_NEXT_EFFECTIVE_DATE: t14,
};
for (const [k, v] of PLACEHOLDER) env[k] = v;
const info = loadMerchantInfo(env);
const label = (s: string) => PLACEHOLDER.reduce((acc, [, v, p]) => acc.split(v).join(p), s);

const locale = (process.env.REVIEW_LOCALE === "en" ? "en" : "ka") as "ka" | "en";
const TITLE = {
  ka: { terms: "წესები და პირობები", refunds: "მიწოდება, გაუქმება და თანხის დაბრუნება", privacy: "კონფიდენციალურობის პოლიტიკა" },
  en: { terms: "Terms and Conditions", refunds: "Delivery, Cancellation and Refunds", privacy: "Privacy Policy" },
}[locale];
const parts: string[] = [
  locale === "ka" ? `# იურიდიული ტექსტები საბოლოო განხილვისთვის (KA), T0 = ${t0}, T14 = ${t14}` : `# Legal texts for final review (EN), T0 = ${t0}, T14 = ${t14}`,
  "",
  locale === "ka"
    ? "> გენერირებულია რელიზის კოდიდან (`lib/legal/versions.ts`), იმავე ფორმით, რომლითაც ტექსტი იჰეშება და `legal_texts`-ში ინახება. ‹…› = კომპანიის მონაცემი, რომელიც production-ში Render env-დან ივსება. თარიღები მაგალითია: რეალური T0 = დამტკიცებული გამოქვეყნების დღე. არ არის იურისტის მიერ დამტკიცებული."
    : "> Generated from the release code (`lib/legal/versions.ts`) in the exact form that is hashed and stored in `legal_texts`. ‹…› = company detail filled from Render env in production. Dates are examples: the real T0 is the approved publication day. Not approved by a lawyer.",
  "",
  locale === "ka" ? "## 1. Checkout-ის ორი checkbox" : "## 1. The two checkout checkboxes",
  "",
  ...V.consentText(locale).split("\n").map((l, i) => `${i + 1}. ${l}`),
  "",
];
(["terms", "refunds", "privacy"] as const).forEach((kind, n) => {
  const text = label(V.policyText(kind, locale, info));
  const note = kind === "privacy" ? (locale === "ka" ? " (T0-დან: მოქმედი ტექსტი + შესწორებები + გაფრთხილება T14-ის ცვლილებებზე)" : " (from T0: live text + corrections + announcement of the T14 changes)") : "";
  parts.push(`## ${n + 2}. ${TITLE[kind]}${note}`, "", `SHA-256 (placeholders, reference only): ${V.sha256Hex(text).slice(0, 16)}…`, "", "```text", text, "```", "");
});
writeFileSync(out, parts.join("\n"));
console.log("written", out);

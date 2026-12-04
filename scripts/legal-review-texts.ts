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
const [t0, out] = process.argv.slice(2);
if (!t0 || !out) throw new Error("usage: legal-review-texts.ts <T0 YYYY-MM-DD> <out.md>");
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
};
for (const [k, v] of PLACEHOLDER) env[k] = v;
const info = loadMerchantInfo(env);
const label = (s: string) => PLACEHOLDER.reduce((acc, [, v, p]) => acc.split(v).join(p), s);

const TITLE = { terms: "წესები და პირობები", refunds: "მიწოდება, გაუქმება და თანხის დაბრუნება", privacy: "კონფიდენციალურობის პოლიტიკა" } as const;
const parts: string[] = [
  `# იურიდიული ტექსტები საბოლოო განხილვისთვის (KA), T0 = ${t0}`,
  "",
  "> გენერირებულია რელიზის კოდიდან (`lib/legal/versions.ts`), იმავე ფორმით, რომლითაც ტექსტი იჰეშება და `legal_texts`-ში ინახება. ‹…› = კომპანიის მონაცემი, რომელიც production-ში Render env-დან ივსება. არ არის იურისტის მიერ დამტკიცებული.",
  "",
  "## 1. Checkout-ის ორი checkbox",
  "",
  ...V.consentText("ka").split("\n").map((l, i) => `${i + 1}. ${l}`),
  "",
];
for (const kind of ["terms", "refunds"] as const) {
  const text = label(V.policyText(kind, "ka", info));
  parts.push(`## ${kind === "terms" ? 2 : 3}. ${TITLE[kind]} — სრული ტექსტი`, "", `SHA-256 (placeholder-ებით, მხოლოდ საცნობაროდ): ${V.sha256Hex(text).slice(0, 16)}…`, "", "```text", text, "```", "");
}
const privacy = V.parsePolicyText(label(V.policyText("privacy", "ka", info)));
const changes = privacy.sections.find((s) => s.title.includes("ცვლილებები ამ პოლიტიკაში"));
parts.push(
  "## 4. კონფიდენციალურობის პოლიტიკა — გაფრთხილება (დანარჩენი ტექსტი = production-ის ტექსტი, უცვლელი)",
  "",
  "**შესავალი (ბოლო წინადადება დამატებულია):**",
  "",
  "```text",
  privacy.lead ?? "",
  "```",
  "",
  `**§${changes?.title}** (ბოლო ხაზი = დამატებული გაფრთხილება):`,
  "",
  "```text",
  ...(changes?.lines ?? []),
  "```",
  "",
);
writeFileSync(out, parts.join("\n"));
console.log("written", out);

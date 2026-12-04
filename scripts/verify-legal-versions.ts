import Module from "node:module";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

/**
 * Immutable legal versioning (migrations/0036, lib/legal/versions.ts; legal review 2026-12-04 R2/R3).
 *
 *  A. Canonical texts: deterministic, hash = SHA-256 of the UTF-8 text, the effective date and merchant
 *     details are part of a policy's version, internal notes are not, the stored form reads back.
 *  B. History: every consent wording that ever existed (git history up to f8054a2) is in 0036; the new
 *     wording covers card and online link; the old formula is unchanged.
 *  C. Database (local MIGRATIONS_DATABASE_URL, optional): legal_texts append-only for every role, hash
 *     checked by the database, API roles shut out; every consent row resolves to its exact text; rows
 *     written by the app since 0036 cite all three documents and the texts match the canonical render.
 *  D. Rendered pages (optional, RENDER_BASE_URL of a running `next dev` with the same env): every
 *     line of the canonical text appears in the page the visitor sees, section by section.
 */
const V = require("../src/lib/legal/versions") as typeof import("../src/lib/legal/versions");
const { loadMerchantInfo } = require("../src/lib/merchant/info") as typeof import("../src/lib/merchant/info");

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail === undefined ? "" : ` — ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}`}`);
  }
}
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** Test merchant details of the payments suites (scripts/verify-m1-hardening.ts) — test values, never real ones. */
const SUITE_MERCHANT_ENV: Record<string, string> = {
  MERCHANT_LEGAL_NAME_KA: "ი/მ ტესტი", MERCHANT_LEGAL_NAME_EN: "IE Test", MERCHANT_ENTITY_TYPE: "IE",
  MERCHANT_ID_CODE: "01234567890", MERCHANT_PUBLISH_ID_CODE: "owner-approved",
  MERCHANT_LEGAL_ADDRESS_KA: "თბილისი, ტესტის ქ. 1", MERCHANT_LEGAL_ADDRESS_EN: "1 Test St, Tbilisi", MERCHANT_PUBLISH_LEGAL_ADDRESS: "owner-approved",
  MERCHANT_ACTUAL_ADDRESS_KA: "თბილისი, ტესტის ქ. 2", MERCHANT_ACTUAL_ADDRESS_EN: "2 Test St, Tbilisi",
  MERCHANT_SUPPORT_EMAIL: "support@verify.test", MERCHANT_PHONE: "+995555000000",
  MERCHANT_SUPPORT_HOURS_KA: "ორშ–პარ, 10:00–18:00", MERCHANT_SUPPORT_HOURS_EN: "Mon–Fri, 10:00–18:00",
};

/** Consent wordings as hashed before 0036 (newline-joined), from git history; prod has one row, 8a15772e…(ka). */
const HISTORICAL_CONSENT_HASHES = [
  "8a15772e4e02", // ka, in force 2026-11-27 … (prod M1 consent)
  "2cf0ada6a132", // en, same release
  "df2e280f2a1a", // ka, 868e08d
  "07b96b3c0bbf", // en, 868e08d
  "8b1bea1e9a00", // ka, 4d63033
  "797afd615e49", // en, 4d63033
];

async function main() {
  const info = loadMerchantInfo({ ...process.env, LEGAL_EFFECTIVE_DATE: process.env.LEGAL_EFFECTIVE_DATE ?? "2026-11-27" });

  console.log("\n--- A. Canonical texts ---");
  const texts = V.currentLegalTexts(info);
  check("A1. 3 policies + consent, both languages (8 texts)", texts.length === 8 && new Set(texts.map((t) => `${t.kind}:${t.locale}`)).size === 8);
  check("A2. Every hash is the SHA-256 of the UTF-8 text", texts.every((t) => t.sha256 === sha(t.content) && /^[0-9a-f]{64}$/.test(t.sha256)));
  check("A3. Deterministic: rendering twice gives the same hashes", JSON.stringify(V.currentLegalTexts(info).map((t) => t.sha256)) === JSON.stringify(texts.map((t) => t.sha256)));
  const terms = V.policyText("terms", "en", info);
  check("A4. The effective date is part of a policy's version", V.sha256Hex(V.policyText("terms", "en", { ...info, values: { ...info.values, legalEffectiveDate: "2027-01-01" } })) !== V.sha256Hex(terms));
  const changedMerchant = { ...info, values: { ...info.values, supportEmail: "changed@example.invalid" } } as typeof info;
  check("A5. A merchant detail shown in the text is part of the version", info.values.supportEmail ? V.sha256Hex(V.policyText("terms", "en", changedMerchant)) !== V.sha256Hex(terms) : true);
  check("A6. Internal review/decision notes are never part of the text", texts.every((t) => !/\[review\]|\[decision\]/i.test(t.content)));
  const parsed = V.parsePolicyText(terms);
  check("A7. Stored form reads back: title, date, numbered sections", parsed.title.length > 0 && parsed.effective === info.values.legalEffectiveDate && parsed.sections.length > 5 && parsed.sections.every((s, i) => s.title.startsWith(`${i + 1}. `)));
  const reversed = [...texts].reverse();
  check("A8. Package version does not depend on order, changes with any text", V.legalPackageVersion(reversed) === V.legalPackageVersion(texts) && V.legalPackageVersion(texts.slice(1)) !== V.legalPackageVersion(texts));
  const ev = V.consentEvidence(info, "ka");
  check("A9. Consent evidence cites the buyer-language texts", ev.termsSha256 === texts.find((t) => t.kind === "terms" && t.locale === "ka")!.sha256 && ev.consentSha256 === texts.find((t) => t.kind === "consent" && t.locale === "ka")!.sha256);

  console.log("\n--- B. Consent wording history ---");
  const mig = readFileSync("src/db/migrations/0036_legal_text_versions.sql", "utf8");
  const literals = [...mig.matchAll(/\('consent', '(ka|en)', \$legal\$([\s\S]*?)\$legal\$\)/g)].map((m) => ({ locale: m[1], hash: sha(m[2]!) }));
  check("B1. 0036 carries every historical consent wording (6 = 3 versions × 2 languages)", HISTORICAL_CONSENT_HASHES.every((h) => literals.some((l) => l.hash.startsWith(h))), literals.map((l) => l.hash.slice(0, 12)));
  const current = { ka: V.consentText("ka"), en: V.consentText("en") };
  check("B2. The consent formula is unchanged (two sentences, newline-joined)", current.ka.split("\n").length === 2 && current.en.split("\n").length === 2);
  check("B3. New wording names both the card and the online link", /ონლაინ/.test(current.ka) && /ბარათ/.test(current.ka) && /online/.test(current.en) && /card/.test(current.en));
  check("B4. New wording is a new version (old evidence keeps its own hash)", !HISTORICAL_CONSENT_HASHES.some((h) => sha(current.ka).startsWith(h) || sha(current.en).startsWith(h)));

  const url = process.env.MIGRATIONS_DATABASE_URL;
  if (url && /127\.0\.0\.1|localhost/.test(url)) {
    console.log("\n--- C. Database ---");
    const postgres = require("postgres") as typeof import("postgres");
    const db = postgres(url, { max: 1, onnotice: () => {} });
    const refused = async (q: string) => db.begin(async (tx) => { await tx.unsafe(q); }).then(() => false, () => true);
    const probe = `verify-legal-versions ${Date.now()}`;
    await db`insert into legal_texts (sha256, kind, locale, content) values (${sha(probe)}, 'terms', 'en', ${probe}) on conflict do nothing`;
    check("C1. A wrong hash is refused by the database", await refused(`insert into legal_texts (sha256, kind, locale, content) values ('${"a".repeat(64)}', 'terms', 'en', 'x')`));
    check("C2. UPDATE refused (even for the owner)", await refused(`update legal_texts set content = 'x' where sha256 = '${sha(probe)}'`));
    check("C3. DELETE refused", await refused(`delete from legal_texts where sha256 = '${sha(probe)}'`));
    check("C4. TRUNCATE refused", await refused(`truncate legal_texts cascade`));
    const grants = await db<{ grantee: string; p: string }[]>`select grantee, string_agg(privilege_type, ',' order by privilege_type) as p from information_schema.role_table_grants where table_name = 'legal_texts' and grantee in ('app_runtime', 'anon', 'authenticated', 'service_role') group by grantee`;
    check("C5. app_runtime: SELECT + INSERT only; Data API roles: nothing", grants.length === 1 && grants[0]!.grantee === "app_runtime" && grants[0]!.p === "INSERT,SELECT", grants);
    const orphans = await db`select count(*)::int as n from checkout_consents c where not exists (select 1 from legal_texts t where t.sha256 = c.consent_text_sha256)`;
    check("C6. Every consent row's sentences exist as text (no orphan hash)", orphans[0]!.n === 0, orphans[0]);
    const fk = await db`select convalidated from pg_constraint where conname = 'checkout_consents_consent_text_fk'`;
    check("C7. Consent text foreign key is validated for existing rows", fk[0]?.convalidated === true);
    const rows = await db<{ locale: string; terms: string; privacy: string; refunds: string; version: string; ok: boolean }[]>`
      select c.locale, c.terms_sha256 as terms, c.privacy_sha256 as privacy, c.refunds_sha256 as refunds, c.legal_version as version,
             bool_and(t.sha256 = encode(sha256(convert_to(t.content, 'UTF8')), 'hex')) as ok
      from checkout_consents c join legal_texts t on t.sha256 in (c.consent_text_sha256, c.terms_sha256, c.privacy_sha256, c.refunds_sha256)
      where c.legal_version is not null group by 1, 2, 3, 4, 5`;
    if (rows.length) {
      check(`C8. ${rows.length} app-written consent row(s) since 0036: every cited text present and hash-true`, rows.every((r) => r.ok));
      // Rows written by the payments suites use their test merchant details and LEGAL_EFFECTIVE_DATE 2026-01-01
      // (scripts/verify-m1-hardening.ts): render the same way and the hashes must be identical.
      const suiteInfo = loadMerchantInfo({ ...SUITE_MERCHANT_ENV, LEGAL_EFFECTIVE_DATE: "2026-01-01" });
      const suiteTexts = V.currentLegalTexts(suiteInfo);
      const want = (kind: string, locale: string) => suiteTexts.find((t) => t.kind === kind && t.locale === locale)!.sha256;
      const exact = rows.filter((r) => r.terms === want("terms", r.locale) && r.privacy === want("privacy", r.locale) && r.refunds === want("refunds", r.locale) && r.version === V.legalPackageVersion(suiteTexts));
      check("C9. Stored Terms/Privacy/Refunds hashes + package version equal a fresh canonical render (same env)", exact.length === rows.length, { rows: rows.length, exact: exact.length });
      const stored = await db<{ content: string }[]>`select content from legal_texts where sha256 = ${rows[0]!.terms}`;
      check("C10. Stored Terms read back into numbered sections", V.parsePolicyText(stored[0]!.content).sections.length > 5);
    } else console.log("  (C8–C10 skipped: no consent rows written since 0036 — run a payments suite first)");
    await db.end();
  } else console.log("\n(C skipped: no local MIGRATIONS_DATABASE_URL)");

  const base = process.env.RENDER_BASE_URL;
  if (base) {
    console.log("\n--- D. Rendered pages ---");
    const norm = (s: string) => s.replace(/\s+/g, " ").replace(/[“”„]/g, '"').trim();
    const pageText = (html: string) =>
      norm(
        (html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html)
          .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
          .replace(/<!--[\s\S]*?-->/g, "")
          // Inline elements join their text to the neighbours; block elements separate it.
          .replace(/<\/?(strong|b|em|i|a|span|code|bdi)(\s[^>]*)?>/g, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " "),
      );
    const PATH = { terms: "/terms", privacy: "/privacy", refunds: "/delivery-and-refunds" } as const;
    for (const locale of V.LEGAL_LOCALES) {
      for (const kind of V.POLICY_KINDS) {
        const res = await fetch(`${base}${locale === "en" ? "/en" : ""}${PATH[kind]}`);
        const page = pageText(await res.text());
        const p = V.parsePolicyText(V.policyText(kind, locale, info));
        // Units the page renders as separate text: titles, paragraphs, list items, table cells.
        const units = [p.title, ...(p.lead ? [p.lead] : []), ...p.sections.flatMap((s) => [s.title.replace(/^\d+\.\s*/, ""), ...s.lines.flatMap((l) => ((l.includes(": ") && l.includes("; ") ? l.replace(/^(•|\d+\.) /, "").split(/; |: /) : [l.replace(/^(•|\d+\.) /, "")])))])]
          .map(norm)
          .filter((u) => u.length > 0)
          // Link targets are added in the plain-text form only: compare the label part.
          .map((u) => u.replace(/ \((qrapp\.ge\/[^)]*|https:\/\/[^)\s]*|[^)]*@[^)]*|\+\d+)\)/g, ""));
        // A callout is stored as "title: text" but rendered as two elements: accept both halves on the page.
        const onPage = (u: string) => page.includes(u) || (u.includes(": ") && [u.slice(0, u.indexOf(": ")), u.slice(u.indexOf(": ") + 2)].every((h) => page.includes(h)));
        const missing = units.filter((u) => !onPage(u));
        check(`D. ${locale} ${kind}: every canonical line is on the rendered page (${units.length} units)`, res.ok && missing.length === 0, missing.slice(0, 3));
      }
    }
  } else console.log("\n(D skipped: set RENDER_BASE_URL to a running dev server with the same env)");

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});

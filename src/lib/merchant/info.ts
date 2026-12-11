import { z } from "zod";
import type { Locale } from "@/lib/i18n/config";
import { DEMO_MERCHANT_ENV } from "./demo";

/**
 * The merchant's own identity and contact details, shown on the public
 * information pages and in the site footer (Bank of Georgia's merchant
 * website requirements: legal name, identification code, address, email,
 * phone). They are deployment configuration, not code: set them per
 * environment (MERCHANT_* variables, see docs/merchant/MERCHANT_INFORMATION.md).
 *
 * Nothing here is ever invented. A value that is unset, or set but invalid,
 * resolves to null and is listed in `missing`/`invalid`; the UI then renders
 * an explicit "not yet published" marker (components/site/merchant-value.tsx)
 * instead of anything that could pass for real data.
 *
 * Pure (no `server-only`, no process.env access) so tests and the
 * ops:check-merchant-info script can call it with any environment.
 */

export const ENTITY_TYPES = ["LLC", "JSC", "IE", "OTHER"] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

type FieldSpec = {
  env: string;
  /** Required before the site can be presented as complete (BOG list). */
  required: boolean;
  schema: z.ZodType<string>;
  /** What the owner must provide, for the checklist. */
  describe: string;
};

const text = z.string().trim().min(2).max(300);
/** A real calendar date, YYYY-MM-DD (2026-02-30 is refused). */
const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
  }, "not a calendar date");

/** Privacy §14: material changes are announced at least 14 full days ahead — neither the day of publication nor the day of effect counts. */
export const PRIVACY_NOTICE_MIN_DAYS = 15;

export function addCalendarDays(isoDay: string, days: number): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const MERCHANT_FIELDS = {
  legalNameKa: { env: "MERCHANT_LEGAL_NAME_KA", required: true, schema: text, describe: "Registered legal name, in Georgian, exactly as in the registry extract" },
  legalNameEn: { env: "MERCHANT_LEGAL_NAME_EN", required: true, schema: text, describe: "Registered legal name, in Latin script (as on the registry extract / bank documents)" },
  entityType: {
    env: "MERCHANT_ENTITY_TYPE",
    required: true,
    schema: z.enum(ENTITY_TYPES),
    describe: "Legal form: LLC (შპს), JSC (სს), IE (ინდ. მეწარმე) or OTHER",
  },
  idCode: {
    env: "MERCHANT_ID_CODE",
    required: true,
    // 9 digits for a company identification code; 11 for an individual
    // entrepreneur's personal number.
    schema: z.string().trim().regex(/^(\d{9}|\d{11})$/, "9 or 11 digits"),
    describe: "Identification code (ს/კ): 9 digits, or 11 for an individual entrepreneur",
  },
  legalAddressKa: { env: "MERCHANT_LEGAL_ADDRESS_KA", required: true, schema: text, describe: "Registered legal address, in Georgian" },
  legalAddressEn: { env: "MERCHANT_LEGAL_ADDRESS_EN", required: true, schema: text, describe: "Registered legal address, in English" },
  // Shown as the public CONTACT address — never labelled or used as the registered legal address.
  actualAddressKa: { env: "MERCHANT_ACTUAL_ADDRESS_KA", required: false, schema: text, describe: "Public contact address, in Georgian (not the registered legal address)" },
  actualAddressEn: { env: "MERCHANT_ACTUAL_ADDRESS_EN", required: false, schema: text, describe: "Public contact address, in English (not the registered legal address)" },
  supportEmail: { env: "MERCHANT_SUPPORT_EMAIL", required: true, schema: z.email().trim(), describe: "Customer support email address" },
  phone: {
    env: "MERCHANT_PHONE",
    required: true,
    // Stored as entered; validated as a Georgian number in international form.
    // Any grouping of the 9 digits is accepted ("+995 555 123 456", "+995 555 12 34 56",
    // "+995555123456"); only the digits are validated, the value is shown as entered.
    schema: z
      .string()
      .trim()
      .refine((v) => /^\+995\d{9}$/.test(v.replace(/[\s-]/g, "")), "+995 followed by 9 digits"),
    describe: "Customer contact phone, international format: +995 5XX XX XX XX",
  },
  supportHoursKa: { env: "MERCHANT_SUPPORT_HOURS_KA", required: false, schema: text, describe: "Support hours, in Georgian (e.g. ორშ–პარ, 10:00–18:00)" },
  supportHoursEn: { env: "MERCHANT_SUPPORT_HOURS_EN", required: false, schema: text, describe: "Support hours, in English" },
  privacyEmail: {
    env: "MERCHANT_PRIVACY_EMAIL",
    required: false,
    schema: z.email().trim(),
    describe: "Email for personal-data requests (falls back to the support email when unset)",
  },
  vatStatus: {
    env: "MERCHANT_VAT_STATUS",
    required: false,
    // Owner-declared VAT registration status. Display only: it never changes a
    // price, which always comes from the prices table (checkout snapshot).
    schema: z.enum(["NOT_REGISTERED", "REGISTERED"]),
    describe: "VAT registration status: NOT_REGISTERED or REGISTERED (as confirmed by the owner / accountant)",
  },
  legalEffectiveDate: {
    env: "LEGAL_EFFECTIVE_DATE",
    required: false,
    schema: isoDate,
    describe: "Date the approved terms and policies take effect (YYYY-MM-DD). Set only after legal approval",
  },
  // Independent effective dates (2026-12 two-stage legal release): each policy may take effect on its own
  // date; unset = LEGAL_EFFECTIVE_DATE. See effectiveDateOf().
  termsEffectiveDate: { env: "LEGAL_EFFECTIVE_DATE_TERMS", required: false, schema: isoDate, describe: "Terms and conditions effective date (YYYY-MM-DD); unset = LEGAL_EFFECTIVE_DATE" },
  privacyEffectiveDate: { env: "LEGAL_EFFECTIVE_DATE_PRIVACY", required: false, schema: isoDate, describe: "Privacy policy effective date (YYYY-MM-DD); unset = LEGAL_EFFECTIVE_DATE" },
  refundsEffectiveDate: { env: "LEGAL_EFFECTIVE_DATE_REFUNDS", required: false, schema: isoDate, describe: "Delivery and refunds policy effective date (YYYY-MM-DD); unset = LEGAL_EFFECTIVE_DATE" },
  // The date the announcement of the next privacy change was first published (its T0). Unset = the terms
  // date, as before. Needed once a later terms release moves the terms date past the announcement date.
  privacyNoticeDate: { env: "LEGAL_PRIVACY_NOTICE_DATE", required: false, schema: isoDate, describe: "Date the announced privacy change was first published (YYYY-MM-DD); unset = the terms date" },
  privacyNextEffectiveDate: {
    env: "LEGAL_PRIVACY_NEXT_EFFECTIVE_DATE",
    required: false,
    schema: isoDate,
    describe: "Date announced privacy-policy changes take effect (YYYY-MM-DD); at least 15 calendar days after the terms date (14 full days' notice, Privacy §14)",
  },
} as const satisfies Record<string, FieldSpec>;

export type MerchantField = keyof typeof MERCHANT_FIELDS;
export const MERCHANT_FIELD_NAMES = Object.keys(MERCHANT_FIELDS) as MerchantField[];

/**
 * Registered details the owner must explicitly approve before they can appear
 * on the site. For an individual entrepreneur the registered legal address is
 * typically a home address and the identification code is the personal number,
 * so setting the value is not enough: without the matching approval variable
 * set to exactly PUBLICATION_APPROVED the value is dropped here, before it can
 * reach any page, payload or log. The fields stay `required`, so a withheld
 * detail is still reported as missing (ops:check-merchant-info fails, and the
 * policies cannot read as in effect) and is never omitted silently. See
 * docs/bog-merchant-readiness/LEGAL_DISCLOSURE_MATRIX_2026-11-09.md.
 */
export const PUBLICATION_APPROVED = "owner-approved";
export const PUBLICATION_GATES: readonly { env: string; fields: readonly MerchantField[] }[] = [
  { env: "MERCHANT_PUBLISH_LEGAL_ADDRESS", fields: ["legalAddressKa", "legalAddressEn"] },
  { env: "MERCHANT_PUBLISH_ID_CODE", fields: ["idCode"] },
];

export type MerchantInfo = {
  values: Record<MerchantField, string | null>;
  /** Required fields that are unset or invalid. */
  missing: MerchantField[];
  /** Fields that were set but rejected, with the reason. Their value is null. */
  invalid: { field: MerchantField; env: string; reason: string }[];
  /** Fields that were set but have no recorded owner approval to publish. Their value is null. */
  withheld: MerchantField[];
  complete: boolean;
  /**
   * "demo" when the fictional preview profile is in use (MERCHANT_PROFILE=demo):
   * every value then carries a visible DEMO notice. "configured" otherwise.
   */
  mode: "configured" | "demo";
  /** Why a requested profile was not applied (e.g. demo on production); logged by the server loader. */
  profileRefused?: string;
};

export function parseMerchantInfo(env: Record<string, string | undefined>): MerchantInfo {
  const values = {} as Record<MerchantField, string | null>;
  const invalid: MerchantInfo["invalid"] = [];

  for (const field of MERCHANT_FIELD_NAMES) {
    const spec: FieldSpec = MERCHANT_FIELDS[field];
    const raw = env[spec.env];
    if (raw === undefined || raw.trim() === "") {
      values[field] = null;
      continue;
    }
    const parsed = spec.schema.safeParse(raw);
    if (parsed.success) {
      values[field] = parsed.data;
    } else {
      values[field] = null;
      invalid.push({ field, env: spec.env, reason: parsed.error.issues[0]?.message ?? "invalid" });
    }
  }

  // An announced privacy change may not take effect sooner than 14 full days after it is published, i.e. after
  // the terms date of the release that publishes the announcement (T0). Refused loudly (listed in `invalid`),
  // never shortened silently; the announcement then is not shown and the policies do not read as in effect.
  const next = values.privacyNextEffectiveDate;
  const t0 = values.privacyNoticeDate ?? values.termsEffectiveDate ?? values.legalEffectiveDate;
  if (next !== null && t0 !== null && next < addCalendarDays(t0, PRIVACY_NOTICE_MIN_DAYS)) {
    values.privacyNextEffectiveDate = null;
    invalid.push({ field: "privacyNextEffectiveDate", env: MERCHANT_FIELDS.privacyNextEffectiveDate.env, reason: `must be on or after ${addCalendarDays(t0, PRIVACY_NOTICE_MIN_DAYS)} (notice/terms date + ${PRIVACY_NOTICE_MIN_DAYS} days)` });
  }

  const withheld: MerchantField[] = [];
  for (const gate of PUBLICATION_GATES) {
    if (env[gate.env]?.trim() === PUBLICATION_APPROVED) continue;
    for (const field of gate.fields) {
      if (values[field] === null) continue;
      values[field] = null;
      withheld.push(field);
    }
  }

  const missing = MERCHANT_FIELD_NAMES.filter((f) => MERCHANT_FIELDS[f].required && values[f] === null);
  return { values, missing, invalid, withheld, complete: missing.length === 0, mode: "configured" };
}

/** Production hosts the demo profile is never allowed on. */
const PRODUCTION_HOSTS = new Set(["qrapp.ge", "www.qrapp.ge"]);

/**
 * Is this the production deployment? Either the hosting platform says so
 * (Vercel's VERCEL_ENV=production) or the app's public origin is the
 * production domain. NODE_ENV alone can't tell: preview deployments run with
 * NODE_ENV=production too.
 */
export function isProductionDeployment(env: Record<string, string | undefined>): boolean {
  if (env.VERCEL_ENV === "production") return true;
  try {
    return PRODUCTION_HOSTS.has(new URL(env.NEXT_PUBLIC_APP_URL ?? "").hostname);
  } catch {
    return false;
  }
}

/**
 * The merchant details a deployment shows. Normally the MERCHANT_* variables
 * (parseMerchantInfo). With MERCHANT_PROFILE=demo, the fictional preview
 * profile (./demo.ts) replaces them entirely, so demo and real values never
 * mix, and every value is shown with a DEMO notice. The demo profile is
 * refused on production: there, MERCHANT_PROFILE is ignored and the real
 * variables, with their missing-information safeguards, apply as usual.
 */
export function loadMerchantInfo(env: Record<string, string | undefined>): MerchantInfo {
  const profile = env.MERCHANT_PROFILE?.trim();
  if (!profile) return parseMerchantInfo(env);
  if (profile !== "demo") return { ...parseMerchantInfo(env), profileRefused: `Unknown MERCHANT_PROFILE "${profile}" ignored (only "demo" exists)` };
  if (isProductionDeployment(env)) {
    return { ...parseMerchantInfo(env), profileRefused: "MERCHANT_PROFILE=demo is not allowed on the production deployment; using the real MERCHANT_* variables" };
  }
  return { ...parseMerchantInfo(DEMO_MERCHANT_ENV), mode: "demo" };
}

/** Fields that exist once per language; the rest are language-neutral. */
const LOCALIZED: Partial<Record<string, { ka: MerchantField; en: MerchantField }>> = {
  legalName: { ka: "legalNameKa", en: "legalNameEn" },
  legalAddress: { ka: "legalAddressKa", en: "legalAddressEn" },
  actualAddress: { ka: "actualAddressKa", en: "actualAddressEn" },
  supportHours: { ka: "supportHoursKa", en: "supportHoursEn" },
};

/** The names content may reference as {{merchant.<name>}}. */
export const MERCHANT_TOKENS = ["legalName", "legalAddress", "actualAddress", "supportHours", "entityType", "idCode", "supportEmail", "phone", "privacyEmail", "vatStatus", "vatNotice", "privacyNextEffectiveDate"] as const;
export type MerchantToken = (typeof MERCHANT_TOKENS)[number];

export function isMerchantToken(name: string): name is MerchantToken {
  return (MERCHANT_TOKENS as readonly string[]).includes(name);
}

/** The underlying field a token reads in this locale (privacyEmail falls back to supportEmail). */
export function resolveMerchantToken(info: MerchantInfo, token: MerchantToken, locale: Locale): { field: MerchantField; value: string | null } {
  const localized = LOCALIZED[token];
  if (localized) {
    const field = localized[locale];
    return { field, value: info.values[field] };
  }
  if (token === "vatNotice") return { field: "vatStatus", value: info.values.vatStatus };
  if (token === "privacyNextEffectiveDate") {
    const d = info.values.privacyNextEffectiveDate;
    return { field: "privacyNextEffectiveDate", value: d === null ? null : formatLegalDate(d, locale) };
  }
  if (token === "privacyEmail" && info.values.privacyEmail === null) {
    return { field: "supportEmail", value: info.values.supportEmail };
  }
  const field = token as MerchantField;
  return { field, value: info.values[field] };
}

/**
 * The seller identity shown on the checkout screen (E-Commerce Law Art. 4(1)(d)
 * identification code; Consumer Protection Law Art. 5(1)(b) legal address).
 * Only a real configured profile qualifies: never the fictional demo profile,
 * and nothing at all until a registered name is set. The registered address and
 * ID come from `info.values`, so the publication gates (PUBLICATION_GATES)
 * already apply: a withheld detail is null here and is simply not rendered.
 */
export type CheckoutSeller = { name: string; idCode: string | null; legalAddress: string | null; supportEmail: string | null };

export function checkoutSeller(info: MerchantInfo, locale: Locale): CheckoutSeller | null {
  if (info.mode !== "configured") return null;
  const name = resolveMerchantToken(info, "legalName", locale).value;
  if (name === null) return null;
  return { name, idCode: info.values.idCode, legalAddress: resolveMerchantToken(info, "legalAddress", locale).value, supportEmail: info.values.supportEmail };
}

/** A legal date as the policy pages print it ("20 December 2026" / Georgian long form). */
export function formatLegalDate(isoDay: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ka" ? "ka-GE" : "en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${isoDay}T00:00:00Z`));
}

export type LegalPolicy = "terms" | "privacy" | "refunds";
const POLICY_DATE_FIELD: Record<LegalPolicy, MerchantField> = { terms: "termsEffectiveDate", privacy: "privacyEffectiveDate", refunds: "refundsEffectiveDate" };

/** The date a policy is in effect from: its own LEGAL_EFFECTIVE_DATE_<POLICY>, else LEGAL_EFFECTIVE_DATE. */
export function effectiveDateOf(info: MerchantInfo, policy: LegalPolicy): string | null {
  return info.values[POLICY_DATE_FIELD[policy]] ?? info.values.legalEffectiveDate;
}

/** Today's calendar date in Georgia (Asia/Tbilisi), as YYYY-MM-DD. */
export function tbilisiDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tbilisi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Are the published Terms / Privacy / Delivery and Refunds policies in force?
 * Only when each policy's effective date (effectiveDateOf: its own date, else
 * LEGAL_EFFECTIVE_DATE) is set (only after legal approval, never guessed) and
 * has arrived in Georgia. Real-money checkout
 * stays closed until then (lib/payments/checkout-gate.ts): a buyer cannot be
 * asked to agree to terms the site itself labels "not yet in effect".
 */
export function policiesInEffect(info: MerchantInfo, now: Date = new Date()): boolean {
  const today = tbilisiDate(now);
  return (["terms", "privacy", "refunds"] as const).every((p) => {
    const date = effectiveDateOf(info, p);
    return date !== null && date <= today;
  });
}

/**
 * The sales channels the Marketplace Admin knows (migrations/0037). Pure data
 * and pure functions: no server-only import, so verify scripts and tests can
 * use it. The database repeats every format rule
 * (marketplace_orders_external_ref_format), so this file is the friendly
 * first check, not the only one.
 *
 * Formats for FIVERR, GUMROAD and PAYHIP are taken from the platforms' public
 * documentation and are PROVISIONAL until the first real order of each is
 * recorded (docs/international/marketplaces/MULTI_MARKETPLACE_ADMIN.md §3).
 */
export const MARKETPLACES = ["ETSY", "FIVERR", "GUMROAD", "PAYHIP", "MANUAL"] as const;
export type Marketplace = (typeof MARKETPLACES)[number];

export type PlatformSpec = {
  label: string;
  /** Env var that switches this channel on (together with MARKETPLACE_ORDERS_ENABLED). */
  flag: string;
  /** Pattern for the order reference AFTER normalizeOrderId. Mirrors the 0037 CHECK. */
  orderId: RegExp;
  /** Etsy only: a receipt can hold several transaction lines. */
  transactionId: RegExp | null;
  /** Shown under the input. */
  orderIdHint: string;
  /** Where the admin checks payment. MANUAL orders also state how they were paid. */
  checkedIn: readonly CheckedIn[];
  /** Reserved for a future, separately reviewed integration. Never usable from the app today. */
  futureVerification: "ETSY_API" | "GUMROAD_PING" | "PAYHIP_WEBHOOK" | null;
};

export const CHECKED_IN = ["SELLER_PANEL", "MARKETPLACE_EMAIL", "BANK_STATEMENT", "PAYMENT_PROVIDER"] as const;
export type CheckedIn = (typeof CHECKED_IN)[number];
/** How a MANUAL order was paid. Marketplace orders are always paid on the marketplace. */
export const MANUAL_PAYMENT_METHODS = ["BANK_TRANSFER", "PAYMENT_LINK", "CASH", "OTHER"] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const PLATFORMS: Record<Marketplace, PlatformSpec> = {
  ETSY: {
    label: "Etsy",
    flag: "MARKETPLACE_ETSY_ENABLED",
    orderId: /^[0-9]{1,20}$/,
    transactionId: /^[0-9]{1,20}$/,
    orderIdHint: "Receipt number, digits only (e.g. 3456789012)",
    checkedIn: ["SELLER_PANEL", "MARKETPLACE_EMAIL"],
    futureVerification: "ETSY_API",
  },
  FIVERR: {
    label: "Fiverr",
    flag: "MARKETPLACE_FIVERR_ENABLED",
    orderId: /^FO[A-Z0-9]{6,24}$/,
    transactionId: null,
    orderIdHint: "Order number starting with FO (e.g. FO81A2B3C4D5)",
    checkedIn: ["SELLER_PANEL", "MARKETPLACE_EMAIL"],
    futureVerification: null,
  },
  GUMROAD: {
    label: "Gumroad",
    flag: "MARKETPLACE_GUMROAD_ENABLED",
    orderId: /^[A-Za-z0-9_-]{6,40}={0,2}$/,
    transactionId: null,
    orderIdHint: "Sale ID from the Gumroad sale (letters, digits, - _ and up to two =)",
    checkedIn: ["SELLER_PANEL", "MARKETPLACE_EMAIL"],
    futureVerification: "GUMROAD_PING",
  },
  PAYHIP: {
    label: "Payhip",
    flag: "MARKETPLACE_PAYHIP_ENABLED",
    orderId: /^[A-Za-z0-9_-]{4,40}$/,
    transactionId: null,
    orderIdHint: "Transaction ID from the Payhip sale",
    checkedIn: ["SELLER_PANEL", "MARKETPLACE_EMAIL", "PAYMENT_PROVIDER"],
    futureVerification: "PAYHIP_WEBHOOK",
  },
  MANUAL: {
    label: "Manual (outside marketplaces)",
    flag: "MARKETPLACE_MANUAL_ENABLED",
    orderId: /^MAN-[A-Z0-9][A-Z0-9-]{2,27}$/,
    transactionId: null,
    orderIdHint: "Your own reference: MAN- then letters, digits or - (e.g. MAN-2026-001)",
    checkedIn: ["BANK_STATEMENT", "PAYMENT_PROVIDER"],
    futureVerification: null,
  },
};

export function isMarketplace(value: unknown): value is Marketplace {
  return typeof value === "string" && (MARKETPLACES as readonly string[]).includes(value);
}

/**
 * Canonical form of a pasted reference: trimmed; Fiverr and manual references
 * upper-cased and a leading "#" dropped (Fiverr shows "#FO…"). Gumroad and
 * Payhip ids keep their case (they may be case-sensitive); duplicates are
 * still refused case-insensitively by the database.
 */
export function normalizeOrderId(marketplace: Marketplace, raw: string): string {
  const v = raw.trim().replace(/^#/, "");
  return marketplace === "FIVERR" || marketplace === "MANUAL" ? v.toUpperCase() : v;
}

export function validOrderId(marketplace: Marketplace, id: string): boolean {
  return PLATFORMS[marketplace].orderId.test(id);
}

export function validTransactionId(marketplace: Marketplace, id: string | undefined): boolean {
  if (id === undefined || id === "") return true;
  const re = PLATFORMS[marketplace].transactionId;
  return re !== null && re.test(id);
}

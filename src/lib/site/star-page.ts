import "server-only";
import { getLocale } from "next-intl/server";
import { requestCurrency } from "@/lib/currency/server";
import { getOnlineDisplayPrice } from "@/lib/online-gift/price";
import { formatMinorAmount } from "@/lib/format/money";
import { checkoutSeller } from "@/lib/merchant/info";
import { getMerchantInfo } from "@/lib/merchant/server";
import { localizedPath } from "@/lib/i18n/routing";
import { PHOTOS } from "@/components/site/home/photos";
import { onlineGiftEnabled } from "@/lib/online-gift/flag";
import { GALLERY_THEMES, OCCASION_KEYS, OCCASIONS, emotionsLandingEnabled, prototypePriceMinor } from "./emotions";

/** The prototype pages exist only with EMOTIONS_LANDING_ENABLED=1 and the online gift on (404 otherwise). */
export function starPagesAvailable(): boolean {
  return emotionsLandingEnabled() && onlineGiftEnabled();
}

export type StarPageData = {
  locale: "ka" | "en";
  createHref: string;
  /** The price in the one currency checkout will charge this visitor (requestCurrency), or null. */
  price: { label: string; currency: string; amount: string } | null;
  /** Registered operator name and support email from the merchant settings; null when unset or a demo profile. */
  operator: string | null;
  supportEmail: string | null;
  occasions: { key: (typeof OCCASION_KEYS)[number]; themes: string[]; photo: string }[];
  gallery: readonly string[];
  links: { contact: string; refunds: string; partners: string; christmas: string; newyear: string };
};

/** A sample photo for the demo: the smallest encoded width of at least 600 px (public/site/photos). */
function samplePhoto(name: string): string {
  const p = PHOTOS[name as keyof typeof PHOTOS];
  if (!p) return "";
  const width = p.widths.find((w) => w >= 600) ?? p.widths[p.widths.length - 1];
  return `/site/photos/${name}-${width}.webp`;
}

/** Everything the "Your Star" pages need, read from the same sources checkout and the legal pages use. */
export async function loadStarPage(): Promise<StarPageData> {
  const locale = (await getLocale()) === "en" ? "en" : "ka";
  const chosen = await requestCurrency();
  const row = await getOnlineDisplayPrice(chosen.currency);
  const fallback = row ? null : prototypePriceMinor();
  const price = row
    ? { label: formatMinorAmount(row.amountMinor, row.currency, locale), currency: row.currency, amount: (row.amountMinor / 100).toFixed(2) }
    : fallback
      ? { label: formatMinorAmount(fallback, "GEL", locale), currency: "GEL", amount: (fallback / 100).toFixed(2) }
      : null;
  // The same published seller details checkout shows (null unless configured, never the demo profile).
  const seller = checkoutSeller(getMerchantInfo(), locale);
  const L = (p: string) => localizedPath(p as Parameters<typeof localizedPath>[0], locale);
  return {
    locale,
    createHref: L("/gift"),
    price,
    operator: seller?.name ?? null,
    supportEmail: seller?.supportEmail ?? null,
    gallery: GALLERY_THEMES,
    occasions: OCCASION_KEYS.map((key) => ({ key, themes: OCCASIONS[key].themes, photo: samplePhoto(OCCASIONS[key].photo) })),
    links: { contact: L("/contact"), refunds: L("/delivery-and-refunds"), partners: L("/for-partners"), christmas: L("/christmas-greetings"), newyear: L("/new-year-greetings") },
  };
}

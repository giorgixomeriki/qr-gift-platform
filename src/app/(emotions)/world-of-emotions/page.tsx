import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { localizedPath } from "@/lib/i18n/routing";
import { onlineGiftEnabled } from "@/lib/online-gift/flag";
import { getOnlineDisplayPrice } from "@/lib/online-gift/price";
import { formatMinorAmount } from "@/lib/format/money";
import { EMOTIONS_COPY, OCCASION_KEYS, OCCASIONS, emotionsLandingEnabled, intlDisplayPrices, prototypePriceMinor } from "@/lib/site/emotions";
import { PHOTOS } from "@/components/site/home/photos";
import { EmotionsLanding } from "@/components/emotions/landing";
import "@/components/emotions/emotions.css";

/**
 * /world-of-emotions (KA) and /en/world-of-emotions — PROTOTYPE for owner
 * review (lib/site/emotions.ts). 404 unless EMOTIONS_LANDING_ENABLED=1 and the
 * online gift is on. noindex and not in the sitemap until approved.
 */
export const dynamic = "force-dynamic";

function available() {
  return emotionsLandingEnabled() && onlineGiftEnabled();
}

async function pageLocale(): Promise<"ka" | "en"> {
  return (await getLocale()) === "en" ? "en" : "ka";
}

export async function generateMetadata(): Promise<Metadata> {
  if (!available()) return { robots: { index: false, follow: false } };
  const copy = EMOTIONS_COPY[await pageLocale()];
  return publicPageMetadata({ path: "/world-of-emotions", title: copy.metaTitle, description: copy.metaDescription, absoluteTitle: true, indexable: false });
}

/** A sample photo for the demo: the smallest encoded width of at least 600 px (public/site/photos). */
function samplePhoto(name: string): string | null {
  const p = PHOTOS[name as keyof typeof PHOTOS];
  if (!p) return null;
  const width = p.widths.find((w) => w >= 600) ?? p.widths[p.widths.length - 1];
  return `/site/photos/${name}-${width}.webp`;
}

export default async function WorldOfEmotionsPage() {
  if (!available()) notFound();
  const locale = await pageLocale();
  const row = await getOnlineDisplayPrice();
  const fallback = prototypePriceMinor();
  const price = row ? formatMinorAmount(row.amountMinor, row.currency, locale) : fallback ? formatMinorAmount(fallback, "GEL", locale) : null;
  const occasions = OCCASION_KEYS.map((key) => ({ key, themes: OCCASIONS[key].themes, photo: samplePhoto(OCCASIONS[key].photo) ?? "" }));

  return (
    <EmotionsLanding
      copy={EMOTIONS_COPY[locale]}
      locale={locale}
      createHref={localizedPath("/gift", locale)}
      price={price}
      intlPrices={intlDisplayPrices()}
      occasions={occasions}
    />
  );
}

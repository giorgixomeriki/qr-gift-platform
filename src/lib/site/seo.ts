import "server-only";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { publicEnv } from "@/lib/env.public";
import { getMerchantInfo } from "@/lib/merchant/server";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { localesOf, localizedPath } from "@/lib/i18n/routing";

/**
 * Search and sharing metadata for the PUBLIC marketing pages (lib/i18n/routing.ts):
 * canonical URL in the page's own language, hreflang alternates (+ x-default
 * = Georgian, or English for English-only pages), Open Graph and Twitter
 * cards with an image in the page's language (public/og/), and `index` — the root
 * layout keeps everything else noindex.
 *
 * Internal review or demo deployments (SITE_REVIEW_MARKERS=1 or the demo
 * merchant profile — the same rule as getSiteContext) stay noindex.
 */
export const SITE_NAME = "QR STARR";
/** Default sharing image per language (public/og/): the logo with three designs, their text in that language. */
export const OG_IMAGE: Record<Locale, { url: string; width: number; height: number }> = {
  ka: { url: "/og/qr-starr-og-ka.jpg", width: 1200, height: 630 },
  en: { url: "/og/qr-starr-og-en.jpg", width: 1200, height: 630 },
};

const OG_LOCALE: Record<Locale, string> = { ka: "ka_GE", en: "en_US" };

export function absoluteUrl(path: string): string {
  return new URL(path, publicEnv.NEXT_PUBLIC_APP_URL).toString();
}

export function isIndexableDeployment(): boolean {
  return process.env.SITE_REVIEW_MARKERS !== "1" && getMerchantInfo().mode !== "demo";
}

export async function publicPageMetadata(input: {
  path: string;
  title: string;
  description: string;
  /** Use the title as-is (home, digital gift) instead of the "%s · QR STARR" template. */
  absoluteTitle?: boolean;
  image?: { url: string; width: number; height: number };
  imageAlt?: string;
  /** Extra gate, e.g. a feature flag: false → noindex. */
  indexable?: boolean;
}): Promise<Metadata> {
  const raw = await getLocale();
  const locale: Locale = isLocale(raw) ? raw : defaultLocale;
  const available = localesOf(input.path);
  const pageLocale: Locale = available.includes(locale) ? locale : (available[0] ?? defaultLocale);
  const canonical = localizedPath(input.path, pageLocale);

  const languages: Record<string, string> = {};
  for (const l of available) languages[l] = localizedPath(input.path, l);
  if (available.length > 0) languages["x-default"] = localizedPath(input.path, available.includes(defaultLocale) ? defaultLocale : available[0]!);

  const image = input.image ?? OG_IMAGE[pageLocale];
  const images = [{ ...image, alt: input.imageAlt ?? SITE_NAME }];
  const index = isIndexableDeployment() && input.indexable !== false;

  return {
    metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
    title: input.absoluteTitle ? { absolute: input.title } : input.title,
    description: input.description,
    alternates: { canonical, languages },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: input.title,
      description: input.description,
      url: canonical,
      locale: OG_LOCALE[pageLocale],
      alternateLocale: available.filter((l) => l !== pageLocale).map((l) => OG_LOCALE[l]),
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description: input.description,
      images: images.map((i) => i.url),
    },
    robots: index ? { index: true, follow: true } : { index: false, follow: false },
  };
}

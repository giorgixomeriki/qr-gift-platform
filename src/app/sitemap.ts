import type { MetadataRoute } from "next";
import { localesOf, localizedPath, LOCALIZED_PATHS, EN_ONLY_PATHS } from "@/lib/i18n/routing";
import { absoluteUrl, isIndexableDeployment } from "@/lib/site/seo";
import { onlineGiftEnabled } from "@/lib/online-gift/flag";
import { intlLandingEnabled } from "@/lib/site/intl-landing";
import { starPagesAvailable } from "@/lib/site/star-page";

/**
 * Public marketing pages only, every language, with hreflang alternates
 * (lib/i18n/routing.ts). Greetings (/g, /gift/{token}), dashboards and labs
 * are never listed. Empty on review/demo deployments (they are noindex).
 */
export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!isIndexableDeployment()) return [];
  const paths = [...LOCALIZED_PATHS, ...EN_ONLY_PATHS].filter((p) => {
    if (p === "/gift") return onlineGiftEnabled();
    if (p === "/world-of-emotions") return false; // redirects to the home page
    if (p === "/christmas-greetings" || p === "/new-year-greetings" || p === "/for-partners") return starPagesAvailable();
    // The Your Star home page (/en) replaces the international landing (it redirects there).
    if (p === "/digital-greetings") return onlineGiftEnabled() && intlLandingEnabled() && !starPagesAvailable();
    return true;
  });
  return paths.flatMap((path) => {
    const locales = localesOf(path);
    const languages = Object.fromEntries(locales.map((l) => [l, absoluteUrl(localizedPath(path, l))]));
    return locales.map((locale) => ({
      url: absoluteUrl(localizedPath(path, locale)),
      changeFrequency: "monthly" as const,
      priority: path === "/" ? 1 : path === "/digital-greetings" || path === "/gift" ? 0.9 : path === "/christmas-greetings" || path === "/new-year-greetings" ? 0.8 : 0.6,
      alternates: { languages },
    }));
  });
}

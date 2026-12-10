import type { MetadataRoute } from "next";
import { localesOf, localizedPath, LOCALIZED_PATHS, EN_ONLY_PATHS } from "@/lib/i18n/routing";
import { absoluteUrl, isIndexableDeployment } from "@/lib/site/seo";
import { onlineGiftEnabled } from "@/lib/online-gift/flag";
import { intlLandingEnabled } from "@/lib/site/intl-landing";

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
    if (p === "/world-of-emotions" || p === "/christmas-greetings" || p === "/new-year-greetings" || p === "/for-partners") return false; // prototype: listed only after owner approval (lib/site/emotions.ts)
    if (p === "/digital-greetings") return onlineGiftEnabled() && intlLandingEnabled();
    return true;
  });
  return paths.flatMap((path) => {
    const locales = localesOf(path);
    const languages = Object.fromEntries(locales.map((l) => [l, absoluteUrl(localizedPath(path, l))]));
    return locales.map((locale) => ({
      url: absoluteUrl(localizedPath(path, locale)),
      changeFrequency: "monthly" as const,
      priority: path === "/" ? 1 : path === "/digital-greetings" || path === "/gift" ? 0.9 : 0.6,
      alternates: { languages },
    }));
  });
}

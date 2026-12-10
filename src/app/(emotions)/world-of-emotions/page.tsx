import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { EMOTIONS_COPY } from "@/lib/site/emotions";
import { loadStarPage, starPagesAvailable } from "@/lib/site/star-page";
import { EmotionsLanding } from "@/components/emotions/landing";
import "@/components/emotions/emotions.css";

/**
 * /world-of-emotions (KA) and /en/world-of-emotions: "Send someone a star"
 * PROTOTYPE for owner review (lib/site/emotions.ts). 404 unless
 * EMOTIONS_LANDING_ENABLED=1 and the online gift is on; noindex, not in the sitemap.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if (!starPagesAvailable()) return { robots: { index: false, follow: false } };
  const copy = EMOTIONS_COPY[(await getLocale()) === "en" ? "en" : "ka"];
  return publicPageMetadata({ path: "/world-of-emotions", title: copy.metaTitle, description: copy.metaDescription, absoluteTitle: true, indexable: false });
}

export default async function WorldOfEmotionsPage() {
  if (!starPagesAvailable()) notFound();
  const data = await loadStarPage();
  return <EmotionsLanding copy={EMOTIONS_COPY[data.locale]} data={data} />;
}

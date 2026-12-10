import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { EMOTIONS_COPY, SEASONAL_COPY } from "@/lib/site/emotions";
import { loadStarPage, starPagesAvailable } from "@/lib/site/star-page";
import { EmotionsLanding } from "@/components/emotions/landing";
import "@/components/emotions/emotions.css";

/** /christmas-greetings (KA) and /en/christmas-greetings: seasonal SEO landing, PROTOTYPE (noindex until approved). */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if (!starPagesAvailable()) return { robots: { index: false, follow: false } };
  const c = SEASONAL_COPY.christmas[(await getLocale()) === "en" ? "en" : "ka"];
  return publicPageMetadata({ path: "/christmas-greetings", title: c.metaTitle, description: c.metaDescription, absoluteTitle: true, indexable: false });
}

export default async function ChristmasGreetingsPage() {
  if (!starPagesAvailable()) notFound();
  const data = await loadStarPage();
  return <EmotionsLanding copy={EMOTIONS_COPY[data.locale]} data={data} season={SEASONAL_COPY.christmas[data.locale]} defaultOccasion="newyear" />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { SEASONAL_COPY } from "@/lib/site/emotions";
import { starPagesAvailable } from "@/lib/site/star-page";
import { StarPage } from "@/components/emotions/star-home";

/** /christmas-greetings (KA) and /en/christmas-greetings: seasonal landing (indexable while EMOTIONS_LANDING_ENABLED=1). */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if (!starPagesAvailable()) return { robots: { index: false, follow: false } };
  const c = SEASONAL_COPY.christmas[(await getLocale()) === "en" ? "en" : "ka"];
  return publicPageMetadata({ path: "/christmas-greetings", title: c.metaTitle, description: c.metaDescription, absoluteTitle: true });
}

export default async function ChristmasGreetingsPage() {
  if (!starPagesAvailable()) notFound();
  return <StarPage path="/christmas-greetings" season="christmas" />;
}

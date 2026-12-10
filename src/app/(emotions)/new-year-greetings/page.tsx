import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { SEASONAL_COPY } from "@/lib/site/emotions";
import { starPagesAvailable } from "@/lib/site/star-page";
import { StarPage } from "@/components/emotions/star-home";

/** /new-year-greetings (KA) and /en/new-year-greetings: seasonal landing (indexable while EMOTIONS_LANDING_ENABLED=1). */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if (!starPagesAvailable()) return { robots: { index: false, follow: false } };
  const c = SEASONAL_COPY.newyear[(await getLocale()) === "en" ? "en" : "ka"];
  return publicPageMetadata({ path: "/new-year-greetings", title: c.metaTitle, description: c.metaDescription, absoluteTitle: true });
}

export default async function NewYearGreetingsPage() {
  if (!starPagesAvailable()) notFound();
  return <StarPage path="/new-year-greetings" season="newyear" />;
}

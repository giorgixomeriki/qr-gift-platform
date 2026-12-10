import type { Metadata } from "next";
import { preload } from "react-dom";
import { getLocale, getTranslations } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { DemoRibbon } from "@/components/site/demo-ribbon";
import { Hero } from "@/components/site/home/hero";
import { Demo, Experiences, Finale, Moments, Occasions, Partners, Pricing, Steps, Transform, Trust } from "@/components/site/home/sections";
import { MotionRoot } from "@/components/site/home/motion";
import { PartnerLocations } from "@/components/site/home/locations/section";
import { RevealObserver } from "@/components/site/home/reveal";
import "@/components/site/home/home.css";
import { starPagesAvailable } from "@/lib/site/star-page";
import { EMOTIONS_COPY } from "@/lib/site/emotions";
import { StarPage } from "@/components/emotions/star-home";

/**
 * The bare domain: QR Starr's public home page. It tells the whole story —
 * what the card is, what happens after the scan, what a greeting can hold,
 * the occasions, the partner offer, the price and the reassurances — and
 * routes partners to sign in. Recipients and senders still always arrive via
 * /g/{token}; nothing here creates or opens a greeting.
 *
 * Every fact comes from product constants or the pricing data (copy.tsx);
 * the site footer carries the information pages and the merchant details.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if (starPagesAvailable()) {
    const copy = EMOTIONS_COPY[(await getLocale()) === "en" ? "en" : "ka"];
    return publicPageMetadata({ path: "/", title: copy.metaTitle, description: copy.metaDescription, absoluteTitle: true });
  }
  const t = await getTranslations("landing");
  return publicPageMetadata({ path: "/", title: t("metaTitle"), description: t("metaDescription"), absoluteTitle: true });
}

export default function RootPage() {
  // "Your Star" (direction B) is the home page while EMOTIONS_LANDING_ENABLED=1; the
  // florist / gift-shop sections live on /for-partners. Unset the flag to restore this page.
  if (starPagesAvailable()) {
    return (
      <div className="site-skin sx-page flex min-h-dvh flex-col">
        <DemoRibbon />
        <SiteHeader tone="night" />
        <main id="main" tabIndex={-1} className="w-full flex-1 outline-none">
          <StarPage path="/" />
        </main>
        <SiteFooter tone="night" />
      </div>
    );
  }
  // The Latin display face of this page only (home.css); the headline paints with it.
  preload("/fonts/cormorant-garamond-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <div className="hm site-skin flex min-h-dvh flex-col">
      <DemoRibbon />
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <MotionRoot>
          <Hero />
          <Moments />
          <Steps />
          <Transform />
          <Demo />
          <Experiences />
          <Occasions />
          <Partners />
          <Pricing />
          <PartnerLocations />
          <Trust />
          <Finale />
        </MotionRoot>
      </main>
      <SiteFooter />
      <RevealObserver />
    </div>
  );
}

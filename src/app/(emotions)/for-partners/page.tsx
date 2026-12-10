import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { publicPageMetadata } from "@/lib/site/seo";
import { Partners, Pricing, Steps } from "@/components/site/home/sections";
import { PartnerLocations } from "@/components/site/home/locations/section";
import { MotionRoot } from "@/components/site/home/motion";
import { RevealObserver } from "@/components/site/home/reveal";
import { starPagesAvailable } from "@/lib/site/star-page";
import "@/components/site/home/home.css";

/**
 * /for-partners (KA) and /en/for-partners: PROTOTYPE. The florist / gift-shop
 * offer moves here from the home page unchanged: the same home sections
 * (partner offer, physical QR card steps, card price, partner locations), so
 * physical QR cards and partner sign-in keep working exactly as today.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  if (!starPagesAvailable()) return { robots: { index: false, follow: false } };
  const t = await getTranslations("landing");
  return publicPageMetadata({ path: "/for-partners", title: `${t("partners.title")} · QR STARR`, description: t("partners.lead"), absoluteTitle: true, indexable: false });
}

export default async function ForPartnersPage() {
  if (!starPagesAvailable()) notFound();
  return (
    <div className="hm">
      <MotionRoot>
        <Partners />
        <Steps />
        <Pricing />
        <PartnerLocations />
      </MotionRoot>
      <RevealObserver />
    </div>
  );
}

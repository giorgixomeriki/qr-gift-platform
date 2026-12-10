import { notFound, permanentRedirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { localizedPath } from "@/lib/i18n/routing";
import { starPagesAvailable } from "@/lib/site/star-page";

/** The prototype's address: the landing is now the home page (308, one URL per language). */
export const dynamic = "force-dynamic";

export default async function WorldOfEmotionsPage() {
  if (!starPagesAvailable()) notFound();
  permanentRedirect(localizedPath("/", (await getLocale()) === "en" ? "en" : "ka"));
}

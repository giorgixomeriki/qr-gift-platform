import type { MetadataRoute } from "next";
import { absoluteUrl, isIndexableDeployment } from "@/lib/site/seo";

/**
 * Crawl the public pages; never the private surfaces. Greetings are also
 * noindex + unguessable tokens — this is belt and braces, not the protection.
 * Review/demo deployments disallow everything.
 */
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableDeployment()) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/g/", "/gift/", "/my-gift", "/admin", "/partner", "/api/", "/auth/", "/print/", "/lab/", "/reset-password", "/customer/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}

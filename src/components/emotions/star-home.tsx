import { EMOTIONS_COPY, type SeasonKey, SEASONAL_COPY } from "@/lib/site/emotions";
import { loadStarPage, type StarPageData } from "@/lib/site/star-page";
import { absoluteUrl, SITE_NAME } from "@/lib/site/seo";
import { localizedPath } from "@/lib/i18n/routing";
import { EmotionsLanding } from "./landing";
import "./emotions.css";
import "./star.css";

/**
 * Structured data for the "Your Star" pages: the organisation and site (home),
 * the page itself, its questions, and the product with the price in the
 * currency this page shows (the live pricing row; omitted when unavailable).
 * Only facts the page states: no ratings, no reviews.
 */
function jsonLd(data: StarPageData, path: string, title: string, description: string, faq: { q: string; a: string }[], home: boolean) {
  const url = absoluteUrl(localizedPath(path as Parameters<typeof localizedPath>[0], data.locale));
  const graph: Record<string, unknown>[] = [
    { "@type": "WebPage", "@id": `${url}#page`, url, name: title, description, inLanguage: data.locale },
    {
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
  if (home) {
    graph.push(
      { "@type": "Organization", "@id": `${absoluteUrl("/")}#org`, name: SITE_NAME, url: absoluteUrl("/"), logo: absoluteUrl("/brand/qr-starr-lockup.svg"), ...(data.supportEmail ? { email: data.supportEmail } : {}) },
      { "@type": "WebSite", "@id": `${absoluteUrl("/")}#site`, name: SITE_NAME, url: absoluteUrl("/"), inLanguage: ["ka", "en"] },
    );
  }
  if (data.price) {
    graph.push({
      "@type": "Product",
      name: data.locale === "en" ? "Personal digital greeting" : "პერსონალური ციფრული მილოცვა",
      description,
      brand: { "@type": "Brand", name: SITE_NAME },
      offers: { "@type": "Offer", price: data.price.amount, priceCurrency: data.price.currency, availability: "https://schema.org/InStock", url: absoluteUrl(data.createHref) },
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/** The home page (/, /en) and the seasonal pages: one landing, its JSON-LD. */
export async function StarPage({ path, season }: { path: string; season?: SeasonKey }) {
  const data = await loadStarPage();
  const copy = EMOTIONS_COPY[data.locale];
  const s = season ? SEASONAL_COPY[season][data.locale] : undefined;
  const ld = jsonLd(data, path, s?.metaTitle ?? copy.metaTitle, s?.metaDescription ?? copy.metaDescription, s ? [...s.faq, ...copy.faq.items] : copy.faq.items, !season);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <EmotionsLanding copy={copy} data={data} season={s} defaultOccasion={season ? "newyear" : undefined} />
    </>
  );
}

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { starPagesAvailable } from "@/lib/site/star-page";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { onlineGiftEnabled } from "@/lib/online-gift/flag";
import { getOnlineDisplayPrice } from "@/lib/online-gift/price";
import { formatMinorAmount } from "@/lib/format/money";
import { enabledCurrencies, requestCurrency } from "@/lib/currency/server";
import { CurrencySwitcher } from "@/components/greeting/currency-switcher";
import { getProductFacts } from "@/lib/site/facts";
import { publicPageMetadata } from "@/lib/site/seo";
import { localizedPath } from "@/lib/i18n/routing";
import { copy, DESIGNS, etsyShopUrl, intlLandingEnabled, withFacts } from "@/lib/site/intl-landing";
import "@/components/online-gift/online-gift.css";
import "@/components/site/intl-landing.css";

/**
 * International landing (English only; reached at /en/digital-greetings —
 * middleware sends the unprefixed URL there). 404 unless both the online gift
 * and INTERNATIONAL_LANDING_ENABLED are on: see lib/site/intl-landing.ts.
 * Every CTA leads to the existing /gift start page — no new purchase path.
 */
export const dynamic = "force-dynamic";

const OG = { url: "/og/digital-greetings-og-en.jpg", width: 1200, height: 630 };

function available() {
  return intlLandingEnabled() && onlineGiftEnabled();
}

export async function generateMetadata(): Promise<Metadata> {
  if (!available()) return { robots: { index: false, follow: false } };
  return publicPageMetadata({
    path: "/digital-greetings",
    title: copy.metaTitle,
    description: copy.metaDescription,
    absoluteTitle: true,
    image: OG,
    imageAlt: copy.ogAlt,
  });
}

export default async function DigitalGreetingsPage() {
  // The Your Star home page in English replaces this landing: one indexable page, links kept.
  if (starPagesAvailable()) permanentRedirect("/en");
  if (!available()) notFound();
  const facts = getProductFacts();
  const f = (s: string) => withFacts(s, facts);
  const currencies = enabledCurrencies();
  const multi = currencies.length > 1;
  const chosen = await requestCurrency();
  const price = await getOnlineDisplayPrice(chosen.currency);
  const start = localizedPath("/gift", "en");
  const etsy = etsyShopUrl();

  return (
    <div className="og ix" data-testid="intl-landing" lang="en">
      <section className="ix-hero">
        <div className="ix-hero__copy">
          <p className="og-kicker">{copy.hero.eyebrow}</p>
          <h1 className="ix-title">
            {copy.hero.title} <em>{copy.hero.titleAccent}</em>
          </h1>
          <p className="og-lead">{copy.hero.lead}</p>
          <div className="ix-ctas">
            <a className="og-btn og-btn--primary" href={start} data-testid="intl-cta-primary">
              {copy.hero.primary}
              <ArrowRight size={16} weight="bold" aria-hidden />
            </a>
            <a className="og-btn og-btn--outline" href="#designs">
              {copy.hero.secondary}
            </a>
          </div>
          <ul className="ix-assure">
            {copy.hero.assurances.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
        <div className="ix-hero__visual">
          <picture>
            <source srcSet="/site/designs/design-romantic-en-720.avif" type="image/avif" />
            <img src="/site/designs/design-romantic-en-720.webp" width={720} height={901} alt={copy.hero.visualAlt} fetchPriority="high" />
          </picture>
        </div>
      </section>

      <section className="ix-section" aria-labelledby="ix-steps">
        <p className="og-kicker">{copy.steps.eyebrow}</p>
        <h2 id="ix-steps" className="ix-h2">
          {copy.steps.title}
        </h2>
        <ol className="og-steps">
          {copy.steps.items.map((s) => (
            <li key={s.title} className="og-step">
              <h3>{s.title}</h3>
              <p>{f(s.body)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="ix-section" id="designs" aria-labelledby="ix-designs">
        <p className="og-kicker">{copy.designs.eyebrow}</p>
        <h2 id="ix-designs" className="ix-h2">
          {copy.designs.title}
        </h2>
        <p className="og-lead ix-narrow">{copy.designs.lead}</p>
        <ul className="ix-designs" data-testid="intl-designs">
          {DESIGNS.map((d) => (
            <li key={d.key}>
              <picture>
                <source srcSet={`/site/designs/design-${d.key}-en-400.avif`} type="image/avif" />
                <img src={`/site/designs/design-${d.key}-en-400.webp`} width={400} height={501} alt={`The ${d.name} design, as the recipient sees it`} loading="lazy" />
              </picture>
              <span>{d.name}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ix-section" aria-labelledby="ix-holds">
        <p className="og-kicker">{copy.holds.eyebrow}</p>
        <h2 id="ix-holds" className="ix-h2">
          {copy.holds.title}
        </h2>
        <ul className="ix-holds">
          {copy.holds.items.map((h) => (
            <li key={h.title}>
              <h3>{h.title}</h3>
              <p>{f(h.body)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="ix-band" aria-labelledby="ix-distance">
        <div className="ix-band__copy">
          <p className="og-kicker">{copy.distance.eyebrow}</p>
          <h2 id="ix-distance" className="ix-h2">
            {copy.distance.title}
          </h2>
          <p className="og-lead ix-narrow">{copy.distance.body}</p>
        </div>
        <picture className="ix-band__visual">
          <source srcSet="/site/designs/design-sakura-dream-en-400.avif" type="image/avif" />
          <img src="/site/designs/design-sakura-dream-en-400.webp" width={400} height={501} alt="" loading="lazy" />
        </picture>
      </section>

      <section className="ix-section ix-price" aria-labelledby="ix-price" data-testid="intl-price">
        <p className="og-kicker">{copy.pricing.eyebrow}</p>
        <h2 id="ix-price" className="ix-h2">
          {copy.pricing.title}
        </h2>
        <div className="ix-price__card">
          {price ? (
            <>
              <p className="ix-price__amount" data-testid="intl-price-amount" data-currency={price.currency}>{formatMinorAmount(price.amountMinor, price.currency, "en")}</p>
              <p className="ix-price__unit">{copy.pricing.perGreeting}</p>
              {multi && <CurrencySwitcher value={chosen.currency} source={chosen.source} options={currencies} className="og-currency" />}
              <p className="og-fine">{multi ? copy.pricing.currencyNoteMulti.replace("{currencies}", currencies.join(currencies.length > 2 ? ", " : " or ").replace(/, ([A-Z]{3})$/, " or $1")) : copy.pricing.currencyNote}</p>
            </>
          ) : (
            <p className="og-fine">{copy.pricing.unavailable}</p>
          )}
          <ul className="ix-assure">
            {copy.pricing.included.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ix-section" aria-labelledby="ix-faq">
        <h2 id="ix-faq" className="ix-h2">
          {copy.faq.title}
        </h2>
        <div className="ix-faq">
          {copy.faq.items.map((q) => (
            <details key={q.q}>
              <summary>{q.q}</summary>
              <p>{f(q.a)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="ix-finale">
        <h2 className="ix-h2">{copy.finale.title}</h2>
        <a className="og-btn og-btn--primary" href={start}>
          {copy.finale.primary}
          <ArrowRight size={16} weight="bold" aria-hidden />
        </a>
        {etsy && (
          <p className="og-fine" data-testid="intl-etsy">
            {copy.finale.etsy}{" "}
            <a href={etsy} rel="noopener" className="ix-link">
              {copy.finale.etsyLink}
            </a>
          </p>
        )}
      </section>
    </div>
  );
}

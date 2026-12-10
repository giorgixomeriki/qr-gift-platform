"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { Play } from "@phosphor-icons/react/dist/ssr/Play";
import { X } from "@phosphor-icons/react/dist/ssr/X";
import { trackFunnel } from "@/lib/analytics-client";
import type { EmotionsCopy, OccasionKey } from "@/lib/site/emotions";
import type { StarPageData } from "@/lib/site/star-page";
import { StarSeal } from "./star-seal";

const DemoGreeting = dynamic(() => import("./demo-greeting"), { ssr: false });

type Locale = "ka" | "en";
type Theme = "romantic" | "birthday" | "wedding" | "celebration" | "elegant" | "minimal" | "luxury-vintage" | "sakura-dream";
type Demo = { theme: string; occasion: OccasionKey };
/** "in lari" etc. for the Georgian charge note. */
const KA_CURRENCY_IN: Record<string, string> = { GEL: "ლარში", USD: "აშშ დოლარში", EUR: "ევროში" };

export type SeasonHero = { eyebrow: string; title: string; lead: string; faq: { q: string; a: string }[] };

/**
 * "Send someone a star" (direction B, PROTOTYPE). Online gifting first: a real
 * greeting in the hero (StarSeal: a star falls and becomes the wax seal, the
 * letter opens on an actual design render), the two CTAs, the price in the one
 * currency checkout will charge, then how it works, a playable sample, trust,
 * pricing, the seasonal pages and a pointer to the partner page. Every create
 * link goes to the existing /gift page; nothing here buys or stores anything.
 */
export function EmotionsLanding({ copy, data, season, defaultOccasion }: { copy: EmotionsCopy; data: StarPageData; season?: SeasonHero; defaultOccasion?: OccasionKey }) {
  const tt = useTranslations("themes");
  const { locale, createHref, price, occasions, links } = data;
  const [occasion, setOccasion] = useState<OccasionKey | null>(defaultOccasion ?? null);
  const [demo, setDemo] = useState<Demo | null>(null);
  const chosen = occasions.find((o) => o.key === occasion) ?? null;
  const heroTheme = season ? "elegant" : "romantic";

  useEffect(() => {
    trackFunnel({ eventType: "LANDING_VIEWED", surface: "emotions", locale });
  }, [locale]);

  const openDemo = useCallback(
    (d: Demo) => {
      trackFunnel({ eventType: "DEMO_OPENED", surface: "emotions", locale, occasion: d.occasion, theme: d.theme as Theme });
      setDemo(d);
    },
    [locale],
  );

  const priceLine = price ? copy.hero.priceLine.replace("{price}", price.label) : copy.hero.priceUnavailable;
  const demoOccasion = occasions.find((o) => o.key === demo?.occasion);
  const playHero = () => openDemo({ theme: chosen?.themes[0] ?? heroTheme, occasion: chosen?.key ?? (season ? "newyear" : "love") });
  const faq = season ? [...season.faq, ...copy.faq.items] : copy.faq.items;

  return (
    <div className="emo" data-testid="emotions-landing">
      <section className="emo-hero emo-hero--star" aria-labelledby="emo-title">
        <div className="emo-hero__glow" aria-hidden />
        <div className="emo-hero__copy">
          <p className="emo-eyebrow">{season?.eyebrow ?? copy.hero.eyebrow}</p>
          <h1 id="emo-title" className="emo-title">
            {season?.title ?? copy.hero.title}
          </h1>
          <p className="emo-lead">{season?.lead ?? copy.hero.lead}</p>
        </div>
        <div className="emo-hero__actions">
          <div className="emo-ctas">
            <a className="emo-btn emo-btn--gold" href={createHref} data-testid="emotions-create">
              {copy.hero.create}
              <ArrowRight size={16} weight="bold" aria-hidden />
            </a>
            <button type="button" className="emo-btn emo-btn--ghost" onClick={playHero} data-testid="emotions-demo">
              <Play size={15} weight="fill" aria-hidden />
              {copy.hero.demo}
            </button>
          </div>
          <p className="emo-price" data-testid="emotions-price" data-currency={price?.currency}>
            {priceLine}
          </p>
        </div>
        <StarSeal theme={heroTheme} locale={locale} caption={copy.hero.cardCaption} onPlay={playHero} />
      </section>

      <section className="emo-section" aria-labelledby="emo-steps">
        <h2 id="emo-steps" className="emo-h2">
          {copy.steps.title}
        </h2>
        <ol className="emo-steps">
          {copy.steps.items.map((s, i) => (
            <li key={s.title}>
              <span className="emo-steps__n" aria-hidden>
                {i + 1}
              </span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="emo-section" aria-labelledby="emo-occasions">
        <h2 id="emo-occasions" className="emo-h2">
          {copy.occasions.title}
        </h2>
        <p className="emo-sub">{copy.occasions.lead}</p>
        <div className="emo-chips" role="radiogroup" aria-labelledby="emo-occasions">
          {occasions.map((o) => (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={occasion === o.key}
              className="emo-chip"
              onClick={() => setOccasion(occasion === o.key ? null : o.key)}
              data-testid={`emotions-occasion-${o.key}`}
            >
              {copy.occasions.labels[o.key]}
            </button>
          ))}
        </div>
        {chosen && (
          <div className="emo-suggest" aria-live="polite" data-testid="emotions-suggestions">
            <p className="emo-suggest__label">{copy.occasions.suggested}</p>
            <ul className="emo-designs">
              {chosen.themes.map((id) => (
                <li key={id}>
                  <button type="button" className="emo-design" onClick={() => openDemo({ theme: id, occasion: chosen.key })} data-testid={`emotions-design-${id}`}>
                    <picture>
                      <source srcSet={`/site/designs/design-${id}-${locale}-400.avif`} type="image/avif" />
                      <img src={`/site/designs/design-${id}-${locale}-400.webp`} width={400} height={501} alt="" loading="lazy" />
                    </picture>
                    <span className="emo-design__caption">
                      <span className="emo-design__name">{tt(`${id}.name`)}</span>
                      <span className="emo-design__cta">
                        <Play size={11} weight="fill" aria-hidden />
                        {copy.occasions.preview}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="emo-section emo-section--split" aria-labelledby="emo-pricing">
        <div className="emo-panel" data-testid="emotions-pricing">
          <h2 id="emo-pricing" className="emo-h2 emo-h2--left">
            {copy.pricing.title}
          </h2>
          {price && (
            <p className="emo-bigprice">
              <span data-testid="intl-price-amount">{price.label}</span> <small>{copy.pricing.perGreeting}</small>
            </p>
          )}
          <ul className="emo-included">
            {copy.pricing.included.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {price && <p className="emo-fine">{copy.pricing.charged.replace("{currency}", locale === "ka" ? (KA_CURRENCY_IN[price.currency] ?? price.currency) : price.currency)}</p>}
          <a className="emo-link" href={links.refunds}>
            {copy.pricing.policies}
          </a>
        </div>
        <div className="emo-panel" data-testid="emotions-trust">
          <h2 className="emo-h2 emo-h2--left">{copy.trust.title}</h2>
          <ul className="emo-trust">
            {copy.trust.items.map((t) => (
              <li key={t.title}>
                <h3>{t.title}</h3>
                <p>{t.body}</p>
              </li>
            ))}
          </ul>
          <p className="emo-fine">
            {data.operator && <>{copy.trust.operator.replace("{name}", data.operator)} </>}
            {data.supportEmail && (
              <>
                {copy.trust.support.split("{email}")[0]}
                <a className="emo-link" href={`mailto:${data.supportEmail}`}>
                  {data.supportEmail}
                </a>
                {copy.trust.support.split("{email}")[1]}{" "}
              </>
            )}
            <a className="emo-link" href={links.contact}>
              {copy.trust.contact}
            </a>
          </p>
        </div>
      </section>

      {!season && (
        <section className="emo-section emo-seasonal" aria-labelledby="emo-seasonal">
          <h2 id="emo-seasonal" className="emo-h2">
            {copy.seasonal.title}
          </h2>
          <p className="emo-sub">{copy.seasonal.lead}</p>
          <div className="emo-ctas">
            <a className="emo-btn emo-btn--ghost" href={links.christmas} data-testid="emotions-christmas">
              {copy.seasonal.christmas}
            </a>
            <a className="emo-btn emo-btn--ghost" href={links.newyear} data-testid="emotions-newyear">
              {copy.seasonal.newyear}
            </a>
          </div>
        </section>
      )}

      <section className="emo-section emo-section--narrow" aria-labelledby="emo-faq">
        <h2 id="emo-faq" className="emo-h2">
          {copy.faq.title}
        </h2>
        <div className="emo-faq">
          {faq.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="emo-closing" aria-labelledby="emo-closing">
        <h2 id="emo-closing" className="emo-h2">
          {copy.closing.title}
        </h2>
        <a className="emo-btn emo-btn--gold" href={createHref}>
          {copy.closing.create}
          <ArrowRight size={16} weight="bold" aria-hidden />
        </a>
        <p className="emo-price">{priceLine}</p>
        <p className="emo-partners">
          {copy.partners.body}{" "}
          <a className="emo-link" href={links.partners} data-testid="emotions-partners">
            {copy.partners.link}
          </a>
        </p>
      </section>

      {demo && (
        <DemoLayer
          copy={copy}
          locale={locale}
          createHref={createHref}
          theme={demo.theme}
          message={copy.samples[demo.occasion]}
          photo={demoOccasion?.photo || null}
          onClose={() => setDemo(null)}
        />
      )}
    </div>
  );
}

function DemoLayer({
  copy,
  locale,
  createHref,
  theme,
  message,
  photo,
  onClose,
}: {
  copy: EmotionsCopy;
  locale: Locale;
  createHref: string;
  theme: string;
  message: string;
  photo: string | null;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);

  // Back (phone gesture or browser) closes the demo instead of leaving the page.
  useEffect(() => {
    returnFocus.current = document.activeElement;
    history.pushState({ emoDemo: true }, "");
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") history.back();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = overflow;
      (returnFocus.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="emo-demo" role="dialog" aria-modal="true" aria-label={copy.hero.demo} data-testid="emotions-demo-layer">
      <DemoGreeting
        themeKey={theme}
        message={message}
        photo={photo}
        ending={
          <div className="emo-demo__end" data-testid="emotions-demo-end">
            <span>{copy.demo.sampleNote}</span>
            <a href={createHref} className="emo-btn emo-btn--gold emo-btn--sm" onClick={() => trackFunnel({ eventType: "REFERRAL_CLICKED", surface: "demo", locale })}>
              {copy.demo.createOwn}
              <ArrowRight size={14} weight="bold" aria-hidden />
            </a>
          </div>
        }
        chrome={
          <button ref={closeRef} type="button" className="reveal__ghost reveal__ghost--chip" onClick={() => history.back()} aria-label={copy.demo.close} data-testid="emotions-demo-close">
            <X size={16} weight="bold" aria-hidden />
          </button>
        }
      />
    </div>
  );
}

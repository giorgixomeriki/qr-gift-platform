"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { Play } from "@phosphor-icons/react/dist/ssr/Play";
import { X } from "@phosphor-icons/react/dist/ssr/X";
import { trackFunnel } from "@/lib/analytics-client";
import type { EmotionsCopy, OccasionKey } from "@/lib/site/emotions";
import { EmotionsSky } from "./sky";

const DemoGreeting = dynamic(() => import("./demo-greeting"), { ssr: false });

type Locale = "ka" | "en";
type Theme = "romantic" | "birthday" | "wedding" | "celebration" | "elegant" | "minimal" | "luxury-vintage" | "sakura-dream";
type Occasion = { key: OccasionKey; themes: string[]; photo: string };
type Demo = { theme: string; occasion: OccasionKey };

/**
 * "The World of Emotions" landing (PROTOTYPE): hero over a night sky, an
 * optional occasion choice that suggests existing designs, and a demo that
 * plays the real recipient experience with sample content. No intro, nothing
 * blocks: every part of the page is readable and usable at once, and the
 * demo opens only on request. Create always leads to the existing /gift page.
 */
export function EmotionsLanding({
  copy,
  locale,
  createHref,
  price,
  intlPrices,
  occasions,
}: {
  copy: EmotionsCopy;
  locale: Locale;
  createHref: string;
  price: string | null;
  intlPrices: string[];
  occasions: Occasion[];
}) {
  const tt = useTranslations("themes");
  const [occasion, setOccasion] = useState<OccasionKey | null>(null);
  const [demo, setDemo] = useState<Demo | null>(null);
  const chosen = occasions.find((o) => o.key === occasion) ?? null;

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

  const priceLine = price ? copy.hero.priceLine.replace("{price}", price) : copy.hero.priceUnavailable;
  const demoOccasion = occasions.find((o) => o.key === demo?.occasion);

  return (
    <div className="emo" data-testid="emotions-landing">
      <section className="emo-hero" aria-labelledby="emo-title">
        <EmotionsSky />
        <div className="emo-hero__glow" aria-hidden />
        <div className="emo-hero__inner">
          <p className="emo-eyebrow">{copy.hero.eyebrow}</p>
          <h1 id="emo-title" className="emo-title">
            {copy.hero.title} <em>{copy.hero.titleAccent}</em>
          </h1>
          <p className="emo-lead">{copy.hero.lead}</p>
          <div className="emo-ctas">
            <a className="emo-btn emo-btn--gold" href={createHref} data-testid="emotions-create">
              {copy.hero.create}
              <ArrowRight size={16} weight="bold" aria-hidden />
            </a>
            <button
              type="button"
              className="emo-btn emo-btn--ghost"
              onClick={() => openDemo({ theme: chosen?.themes[0] ?? "romantic", occasion: chosen?.key ?? "love" })}
              data-testid="emotions-demo"
            >
              <Play size={15} weight="fill" aria-hidden />
              {copy.hero.demo}
            </button>
          </div>
          <p className="emo-price" data-testid="emotions-price">
            {priceLine}
            {intlPrices.length > 0 && <span className="emo-price__intl"> · {copy.hero.intlNote.replace("{prices}", intlPrices.join(" / "))}</span>}
          </p>
        </div>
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

      <section className="emo-section" aria-labelledby="emo-benefits">
        <h2 id="emo-benefits" className="emo-h2">
          {copy.benefits.title}
        </h2>
        <ul className="emo-benefits">
          {copy.benefits.items.map((b) => (
            <li key={b.title}>
              <span className="emo-benefits__star" aria-hidden>
                ✦
              </span>
              <h3>{b.title}</h3>
              <p>{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="emo-section emo-section--narrow" aria-labelledby="emo-faq">
        <h2 id="emo-faq" className="emo-h2">
          {copy.faq.title}
        </h2>
        <div className="emo-faq">
          {copy.faq.items.map((f) => (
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
      </section>

      {demo && (
        <DemoLayer
          copy={copy}
          locale={locale}
          createHref={createHref}
          theme={demo.theme}
          message={copy.samples[demo.occasion]}
          photo={demoOccasion ? demoOccasion.photo : null}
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

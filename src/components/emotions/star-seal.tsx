"use client";

import { Play } from "@phosphor-icons/react/dist/ssr/Play";

/**
 * The hero's opening (CSS only, ~2.6 s, once): a gold star falls and becomes
 * the wax seal of an ivory envelope, the flap lifts, and a real greeting rises
 * out of it: an actual render of the design (public/site/designs), not an
 * illustration. With reduced motion it simply rests opened. Tapping the
 * greeting plays the full interactive sample.
 */
export function StarSeal({ theme, locale, caption, onPlay }: { theme: string; locale: "ka" | "en"; caption: string; onPlay: () => void }) {
  return (
    <figure className="star-seal" data-testid="star-seal">
      <div className="star-seal__stage" aria-hidden>
        <div className="star-seal__back" />
        <div className="star-seal__flap" />
        <svg className="star-seal__star" viewBox="0 0 24 24" width="24" height="24">
          <path d="M12 1.5l2.6 7.1 7.4.3-5.9 4.6 2.1 7.2L12 16.5l-6.2 4.2 2.1-7.2L2 8.9l7.4-.3z" fill="currentColor" />
        </svg>
        <div className="star-seal__wax">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path d="M12 3.5l2 5.4 5.7.3-4.5 3.5 1.6 5.5L12 15l-4.8 3.2 1.6-5.5-4.5-3.5 5.7-.3z" fill="currentColor" />
          </svg>
        </div>
      </div>
      <button type="button" className="star-seal__card" onClick={onPlay} data-testid="star-seal-card">
        <picture>
          <source srcSet={`/site/designs/design-${theme}-${locale}-720.avif`} type="image/avif" />
          <img src={`/site/designs/design-${theme}-${locale}-720.webp`} width={720} height={901} alt="" fetchPriority="high" />
        </picture>
        <span className="star-seal__play">
          <Play size={14} weight="fill" aria-hidden />
        </span>
      </button>
      <div className="star-seal__front" aria-hidden />
      <figcaption className="star-seal__caption">{caption}</figcaption>
    </figure>
  );
}

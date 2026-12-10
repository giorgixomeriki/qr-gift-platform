"use client";

import { Play } from "@phosphor-icons/react/dist/ssr/Play";

const ENV = "/customer/envelope/photo";

/**
 * The hero's opening, built from the same photographic envelope the recipient
 * sees (public/customer/envelope/photo: ivory cotton, burgundy wax with the QR
 * STARR spark). A four-point star falls out of the sky and becomes the wax
 * seal; the seal releases, the flap swings open in 3D, and a real greeting (an
 * actual render of the design, public/site/designs) rises out of the pocket.
 * CSS only (~3.2 s, once), transforms and opacity only; with reduced motion it
 * rests opened. Tapping the greeting plays the full interactive sample.
 */
export function StarSeal({ theme, locale, caption, onPlay }: { theme: string; locale: "ka" | "en"; caption: string; onPlay: () => void }) {
  return (
    <figure className="sx-env-wrap" data-testid="star-seal">
      <div className="sx-env">
        <div className="sx-env__glow" aria-hidden />
        <div className="sx-env__shadow" aria-hidden />
        <img className="sx-env__back" src={`${ENV}/back.webp`} alt="" width={1100} height={775} decoding="async" aria-hidden />
        <div className="sx-env__slot">
          <button type="button" className="sx-env__card" onClick={onPlay} data-testid="star-seal-card" aria-label={caption}>
            <picture>
              <source srcSet={`/site/designs/design-${theme}-${locale}-720.avif`} type="image/avif" />
              <img src={`/site/designs/design-${theme}-${locale}-720.webp`} width={720} height={901} alt="" fetchPriority="high" />
            </picture>
            <span className="sx-env__play" aria-hidden>
              <Play size={15} weight="fill" />
            </span>
          </button>
        </div>
        <img className="sx-env__pocket" src={`${ENV}/pocket.webp`} alt="" width={1100} height={775} decoding="async" aria-hidden />
        <div className="sx-env__flap" aria-hidden>
          <img className="sx-env__flap-front" src={`${ENV}/flap.webp`} alt="" width={1100} height={465} decoding="async" />
          <img className="sx-env__flap-back" src={`${ENV}/flap-inside.webp`} alt="" width={1100} height={465} decoding="async" />
        </div>
        <img className="sx-env__seal" src={`${ENV}/seal.webp`} alt="" width={400} height={400} decoding="async" aria-hidden />
        <span className="sx-env__flash" aria-hidden />
        <span className="sx-env__star" aria-hidden>
          <span className="sx-env__trail" />
        </span>
      </div>
      <figcaption className="sx-env__caption">{caption}</figcaption>
    </figure>
  );
}

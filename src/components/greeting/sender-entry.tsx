"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { FlowShell } from "@/components/flow/shell";
import { EntryEnvelope } from "@/components/customer/entry-envelope";
import { MusicIcon, PhotoIcon, TextIcon, VideoIcon, VoiceIcon } from "@/components/customer/icons";
import { PrimaryAction } from "@/components/customer/primary-action";
import { StarrEmboss } from "@/components/customer/starr-emboss";
import { Notice } from "@/components/ui/notice";
import { startGreetingAction } from "@/lib/greetings/actions";
import { LocaleSwitcher } from "./locale-switcher";

/** Entrance order for the content column (ms) — all of it usable within the first moment. */
const delay = (ms: number) => ({ "--cx-delay": `${ms}ms` }) as CSSProperties;

/**
 * First screen after a sender scans an unused card: the moment a physical
 * gift turns into something personal they're about to write. One job — make
 * the idea click in a few seconds and get one tap on the primary action.
 *
 * The object is the recipient's own photographic envelope with the burgundy
 * QR STARR seal (components/customer/entry-envelope.tsx), sealed on the page's
 * paper, with the card's line set live above it.
 *
 * Mobile: the scene runs edge to edge and the headline rises out of its
 * faded lower edge; then what can go inside. The action with its three facts
 * is a fixed bottom action bar (padded like the recipient's Continue footer),
 * with the content scrolling above it over a measured bottom reservation.
 * Desktop: the text on the left, the table bleeding off the right edge of
 * the window, its faded edge passing under the text column.
 *
 * Material: the page ground is real paper (a tile from a CC0 paper scan, see
 * public/customer/LICENSES.md); what a greeting can hold is a perforated
 * strip of card stock; the facts are set as quiet editorial metadata; the
 * QR Starr maker's mark is blind-embossed at the foot, where a stationer
 * would put it.
 *
 * Editorial framing (desktop only): an out-of-focus sprig of dried
 * gypsophila at the photograph's edge and a window plant's soft shadow on
 * the upper paper — a photograph applied as light, not a pasted cut-out (see
 * the "Editorial framing" section of globals.css). The centre stays clean.
 *
 * Visual language lives in the "Customer design language" section of
 * globals.css (cx-* classes) and components/customer/, so later customer
 * screens can adopt it deliberately.
 */
export function SenderEntry({ publicToken, priceLabel }: { publicToken: string; priceLabel: string | null }) {
  const t = useTranslations("sender.entry");
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  // The fixed action bar's live height, reserved as bottom padding under the
  // content (<lg) so the last content can always scroll clear of the bar.
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState<number | null>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => setBarHeight(bar.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  function handleStart() {
    setFailed(false);
    startTransition(async () => {
      // startGreetingAction redirects on success and never returns in that
      // case — reaching here means it returned an error result instead.
      const result = await startGreetingAction(publicToken);
      if (result && !result.ok) setFailed(true);
    });
  }

  const contentTypes: { Icon: typeof TextIcon; label: string; hint?: string }[] = [
    { Icon: TextIcon, label: t("addMessage") },
    { Icon: PhotoIcon, label: t("addPhoto") },
    { Icon: VideoIcon, label: t("addVideo") },
    { Icon: VoiceIcon, label: t("addVoice") },
    // Music is a link to a Spotify or YouTube track; the tile stays a plain
    // word like the others, and the providers ride along as the accessible
    // name and a hover hint (the wizard's song field names them visibly).
    { Icon: MusicIcon, label: t("addMusic"), hint: t("addMusicHint") },
  ];

  const facts = priceLabel
    ? [
        { value: t("factTimeValue"), label: t("factTimeLabel") },
        { value: priceLabel, label: t("factPriceLabel") },
        { value: t("factPreviewValue"), label: t("factPreviewLabel") },
      ]
    : [];

  return (
    // isolate: a stacking context of its own, so the fixed atmosphere layer
    // sits under this screen's content but above body's paper background.
    // overflow-x-clip: the desktop scene bleeds exactly to the window edge.
    <div className="cx-entry relative isolate overflow-x-clip">
      <div aria-hidden className="cx-atmosphere cx-atmosphere--table pointer-events-none fixed inset-0 -z-10">
        {/* A plant in the window casts its soft shadow across the upper
            paper (desktop only). */}
        <span className="cx-atmosphere__shadow" />
      </div>
      <FlowShell headerEnd={<LocaleSwitcher />} width="wide">
        <div
          className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:items-center lg:gap-0"
          data-testid="sender-entry"
        >
          {/* The recipient's photographic envelope, sealed, on the page's paper. Desktop: right column. */}
          <div className="flex justify-center lg:order-2">
            <EntryEnvelope line={t("eyebrow")} leaving={pending} className="w-full" />
          </div>

          <div
            className="relative z-10 mx-auto flex w-full max-w-[34rem] flex-1 flex-col pb-[var(--entry-bar-h,calc(9.5rem+var(--safe-bottom)))] lg:order-1 lg:mx-0 lg:max-w-none lg:flex-none lg:py-12"
            style={barHeight ? ({ "--entry-bar-h": `${barHeight}px` } as CSSProperties) : undefined}
          >
            <h1 className="cx-rise cx-display text-display text-balance" style={delay(0)}>
              {t("title")}
            </h1>
            <p className="cx-rise cx-lede mt-3 max-w-[30rem] text-body text-pretty lg:max-w-[25rem] lg:mt-5 lg:text-[1.0625rem]" style={delay(40)}>
              {t("subtitle")}
            </p>

            <div className="cx-rise mt-6 max-w-[26rem] [@media(max-height:640px)]:mt-4 lg:mt-8" style={delay(80)}>
              <p id="entry-keepsake-label" className="cx-caption-rule mb-2.5 leading-snug [@media(max-height:640px)]:sr-only">
                {t("contentTypesLabel")}
              </p>
              {/* Informational, not a picker: plain list items, nothing to
                  select here — every greeting can hold all five. */}
              <div className="cx-keepsake">
                <ul aria-labelledby="entry-keepsake-label" className="cx-keepsake__sheet" data-testid="content-type-row">
                  {contentTypes.map(({ Icon, label, hint }) => (
                    <li key={label} className="cx-keepsake__item" title={hint}>
                      <Icon size={22} weight="light" className="cx-keepsake__icon" aria-hidden />
                      <span className="cx-keepsake__label">{label}</span>
                      {hint && <span className="sr-only">{`(${hint})`}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div
              ref={barRef}
              // Phones/tablets: a fixed bottom action bar anchored to the
              // visible viewport, padded like the recipient's Continue footer
              // (bottom = home indicator + 0.75rem, at least 1.25rem; sides
              // clear the safe-area insets). Fixed, not sticky: sticky could
              // only travel inside this column, which real mobile browsers
              // with collapsing toolbars left short of the viewport floor.
              // The column above reserves the bar's measured height.
              // Desktop: back in the left column's flow, unchanged.
              data-testid="entry-action-bar"
              className="cx-rise fixed inset-x-0 bottom-0 z-30 pt-3 pr-[max(1rem,var(--safe-right))] pb-[max(1.25rem,calc(var(--safe-bottom)+0.75rem))] pl-[max(1rem,var(--safe-left))] sm:pr-[max(1.5rem,var(--safe-right))] sm:pl-[max(1.5rem,var(--safe-left))] lg:static lg:z-auto lg:mt-8 lg:max-w-[26rem] lg:p-0"
              style={delay(120)}
            >
              {/* Readability backdrop so content scrolling under the bar
                  fades out before it reaches the action. */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-paper from-65% to-paper/0 lg:hidden"
              />
              <div className="relative mx-auto flex max-w-[34rem] flex-col gap-4 lg:mx-0 lg:max-w-none">
                {failed && (
                  <Notice tone="danger">
                    <span data-testid="start-error">{t("startError")}</span>
                  </Notice>
                )}
                <PrimaryAction onClick={handleStart} loading={pending} disabled={!priceLabel} data-testid="start-greeting-button">
                  {t("cta")}
                </PrimaryAction>

                {priceLabel ? (
                  <ul className="cx-facts" data-testid="activation-price">
                    {facts.map(({ value, label }) => (
                      <li key={label} className="cx-facts__item">
                        <span className="cx-facts__value">{value}</span>
                        <span className="cx-facts__label">{label}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-center text-caption text-danger" data-testid="price-unavailable">
                    {t("priceUnavailable")}
                  </p>
                )}
              </div>
            </div>

            {/* The maker's mark, blind-embossed where a stationer puts it. */}
            <StarrEmboss className="cx-maker mx-auto mt-6 md:mt-4 lg:mt-12 lg:ml-[calc(13rem-0.875rem)]" />
          </div>
        </div>
      </FlowShell>
    </div>
  );
}

"use client";

import { useIsLinkGift } from "./gift-channel";
import type { MusicEmbedFlags } from "@/lib/music/flag";
import { useCallback, useMemo, useState } from "react";
import { LocaleSwitcher } from "./locale-switcher";
import { RecipientReactions, SenderReactionsCard } from "./recipient-reactions";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/lib/i18n/routing";
import { trackFunnel } from "@/lib/analytics-client";
import { ConfirmationLink } from "./confirmation-link";
import { WaxSeal } from "@/components/customer/wax-seal";
import {
  GreetingRenderer,
  type GreetingRenderContent,
} from "./greeting-renderer";
import type { ThemeKey } from "@/lib/themes/registry";
import {
  recordContentPlayedAction,
  refreshRecipientVoiceUrlAction,
} from "@/lib/greetings/recipient-actions";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import { CUSTOM_TEMPLATE_ID, getTemplate } from "@/lib/templates/catalog";
import { groundIsDark, openingFilm } from "@/lib/designs/custom-design";
import type { SoundPlan } from "@/lib/sound/vocabulary";

const NO_EMBED: MusicEmbedFlags = { spotify: false, youtube: false };

export function RecipientView({
  greetingId,
  themeKey,
  themeVersion,
  content,
  isOriginalSender,
  musicEmbed = NO_EMBED,
  serverNow,
  arrivedFromLock = false,
  delivery,
  sound,
  referral = false,
  premium = false,
  publicToken,
  senderReaction,
  reactionsEnabled = false,
}: {
  greetingId: string;
  themeKey: ThemeKey;
  /** The template version the greeting was made with (greetings.theme_version). */
  themeVersion?: number;
  content: GreetingRenderContent;
  isOriginalSender: boolean;
  musicEmbed?: MusicEmbedFlags;
  /** The database clock when the page rendered (the countdown beat counts from it). */
  serverNow?: number;
  /** Came from the Scheduled Reveal lock screen at its moment (?from=lock). */
  arrivedFromLock?: boolean;
  /** Direct online gift, its own sender only: the delivery screen (QR code, printable card, link) and its label. */
  delivery?: { href: string; label: string };
  /** Motion sound design: the plan resolved on the server (lib/sound/flag.ts); absent = silent, as before. */
  sound?: SoundPlan | null;
  /** RECIPIENT_REFERRAL_ENABLED: offer genuine recipients a quiet "Create your own gift" link at the end. */
  referral?: boolean;
  /** PREMIUM_EXPERIENCE_SINCE: this greeting gets the world's recommended presentation and closing scene. */
  premium?: boolean;
  /** REACTIONS_ENABLED: the link's token, so a genuine recipient can react after the ending. Absent = no reactions. */
  publicToken?: string;
  /** The original sender's view of the recipient's reaction (REACTIONS_ENABLED; null when none yet). */
  senderReaction?: { reaction: "heart" | "love" | "happy" | "emotional" | "thankful" | "magical"; reply: string | null } | null;
  /** REACTIONS_ENABLED: the sender's note shows where the reaction will appear (and the reaction once sent). */
  reactionsEnabled?: boolean;
}) {
  const t = useTranslations("success");
  const locale = useLocale();
  const tg = useTranslations("greeting");
  const lang = locale === "en" ? "en" : "ka";
  const referralLink =
    referral && !isOriginalSender ? (
      <a
        href={localizedPath("/gift", lang)}
        onClick={() => trackFunnel({ eventType: "REFERRAL_CLICKED", surface: "recipient", locale: lang })}
        className="reveal__hint underline decoration-1 underline-offset-4"
        data-testid="greeting-referral"
      >
        {tg("referral")}
      </a>
    ) : null;
  const linkGift = useIsLinkGift();
  // A discreet language choice, only before the greeting opens and once it has ended (never over the content).
  const [beatKind, setBeatKind] = useState<string>("opening");
  const roomDark = themeKey === CUSTOM_TEMPLATE_ID ? (content.design ? groundIsDark(content.design) : true) : !!getTemplate(themeKey)?.spec.room.dark;
  const languageChrome =
    beatKind === "opening" || beatKind === "ending" ? <LocaleSwitcher className="reveal__lang" tone={roomDark ? "inverse" : "default"} /> : null;
  // The approved C3 opening (shared with the sender's "See it as the recipient" preview).
  // Create Your Own: the film throws the sender's chosen particles (or, for "none", the envelope simply opens).
  const film = themeKey === CUSTOM_TEMPLATE_ID ? openingFilm(content.design) : { key: themeKey, variant: "C3" as const };
  const opening = useC3Opening(film?.key ?? themeKey, content.photos, film?.variant, film?.palette);
  const handlePlayed = useCallback(
    (type: "video" | "audio") => {
      void recordContentPlayedAction(greetingId, type);
    },
    [greetingId],
  );
  // The voice is signed when the page renders; the player re-signs it when it is reached later (voice-player.tsx).
  const withRefresh = useMemo<GreetingRenderContent>(
    () =>
      content.audio
        ? {
            ...content,
            audio: {
              ...content.audio,
              refresh: () => refreshRecipientVoiceUrlAction(greetingId),
            },
          }
        : content,
    [content, greetingId],
  );

  return (
    <GreetingRenderer
      themeKey={themeKey}
      themeVersion={themeVersion}
      content={withRefresh}
      mode="recipient"
      musicEmbed={musicEmbed}
      serverNow={serverNow}
      continuation={arrivedFromLock}
      onContentPlayed={handlePlayed}
      openingInterlude={film ? opening : undefined}
      sound={sound}
      premium={premium}
      referral={referralLink}
      chrome={languageChrome}
      afterword={publicToken && !isOriginalSender ? <RecipientReactions publicToken={publicToken} /> : undefined}
      onBeatChange={setBeatKind}
      senderBanner={
        isOriginalSender ? (
          // The sender's own first look: a paper note with the seal, never a system toast.
          <div
            className="sx-banner"
            data-testid="sender-success-banner"
            role="status"
          >
            <WaxSeal className="sx-banner__seal" />
            <div className="min-w-0">
              <p className="sx-banner__kicker">{t("kicker")}</p>
              <p className="sx-banner__title">{t("title")}</p>
              <p className="sx-banner__body">{t(linkGift ? "bannerOnline" : "banner")}</p>
              <ConfirmationLink
                greetingId={greetingId}
                label={t("confirmation")}
              />
              {reactionsEnabled && <SenderReactionsCard greetingId={greetingId} reaction={senderReaction ?? null} />}
              {delivery && (
                <a href={delivery.href} className="sx-banner__link ml-4" data-testid="sender-delivery-link">
                  {delivery.label}
                </a>
              )}
            </div>
          </div>
        ) : undefined
      }
    />
  );
}

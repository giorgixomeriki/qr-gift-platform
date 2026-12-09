"use client";

import { useIsLinkGift } from "./gift-channel";
import type { MusicEmbedFlags } from "@/lib/music/flag";
import { useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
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
import { CUSTOM_TEMPLATE_ID } from "@/lib/templates/catalog";
import { openingFilm } from "@/lib/designs/custom-design";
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
}) {
  const t = useTranslations("success");
  const linkGift = useIsLinkGift();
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

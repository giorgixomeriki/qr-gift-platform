import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { env } from "@/lib/env";
import { GiftChannelProvider } from "@/components/greeting/gift-channel";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { getDefaultProductPrice, formatMinorAmount } from "@/lib/payments/display-price";
import { requestCurrency } from "@/lib/currency/server";

/** The buyer's currency for an online gift's price label; a physical card is always GEL. */
async function displayCurrency(channel: string): Promise<string> {
  return channel === "DIRECT_ONLINE" ? (await requestCurrency()).currency : "GEL";
}
import { editTokenCookieName } from "@/lib/security/edit-token";
import { loadDraftForEdit, InvalidEditTokenError } from "@/lib/greetings/content";
import { DraftExpiredError, draftExpiryConfig, expireDraftIfAbandoned } from "@/lib/greetings/draft-session";
import { DraftActivityKeeper } from "@/components/greeting/draft-activity-keeper";
import { loadActiveGreetingForRecipient, loadScheduledGreetingShell, GreetingLockedError, GreetingNowOpenError, RecipientAccessError } from "@/lib/greetings/recipient";
import { parseStoredCountdown } from "@/lib/greetings/countdown";
import { parseStoredDesign } from "@/lib/designs/custom-design";
import { personalStyleEnabled, premiumExperienceFor } from "@/lib/designs/flag";
import { writerEnabled } from "@/lib/ai/writer";
import { reactionsEnabled } from "@/lib/greetings/reactions";
import { greetingSenderVia, reactionForThisSender, senderAccessEnabled, senderPagePath } from "@/lib/greetings/sender-access";
import type { WizardInitialState } from "@/components/greeting/creation-wizard";
import { CreationWizard, RecipientView, ScheduledReveal, SenderEntry, SignatureWizard } from "@/components/greeting/card-states";
import { signatureUiEnabled } from "@/components/signature/flag";
import { getMerchantInfo } from "@/lib/merchant/server";
import { checkoutSeller } from "@/lib/merchant/info";
import { parseStoredMusic } from "@/lib/music/link";
import { getSongMetadata } from "@/lib/music/spotify-metadata";
import { musicEmbedFlags } from "@/lib/music/flag";
import { motionSoundEnabled, recipientSoundPlan } from "@/lib/sound/flag";
import { BlockedPlaceholder, DraftNoAccessPlaceholder, ExpiredPlaceholder, SuspendedPlaceholder } from "@/components/qr/placeholders";

/**
 * The permanent public entry point printed on every physical card
 * (architecture plan §2, §5). Deliberately has no layout chrome of its own —
 * the root layout is already bare, so this renders truly fullscreen with
 * nothing SaaS-shaped around it.
 *
 * Forced dynamic (Phase 2 hardening pass): the "draft"/"active" branches
 * already call cookies(), which opts them out of caching on their own — but
 * the "available" branch (a never-before-scanned QR) calls neither cookies()
 * nor any other dynamic API, so without this it could be picked up by the
 * Full Route Cache and served stale to the next scan of the same physical
 * code after its state has already moved on (e.g. after someone else starts
 * filling it in). This is a staleness/correctness guarantee, not a
 * cross-tenant leak — the token is already part of the path, so any cache
 * would be scoped per-token, never shared across different Greetings.
 */
export const dynamic = "force-dynamic";


type QrEntryProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ step?: string | string[]; from?: string | string[]; payment?: string | string[] }>;
};

export default async function QrEntryPage(props: QrEntryProps) {
  const { token } = await props.params;
  let resolution = await resolveQrState(token);
  // A printed card put back on the shelf with an abandoned draft (migrations/0038):
  // expired here, so whoever scans it next starts clean. Protected drafts (recent
  // edits, an upload or a payment in progress) and online gifts are left alone.
  if (resolution.kind === "draft" && resolution.channel === "PHYSICAL_PARTNER" && (await expireDraftIfAbandoned(resolution.qrId, "scan"))) {
    resolution = await resolveQrState(token);
  }
  // Wording only (gift-channel.tsx): a printed card says "scan the card", a link gift doesn't.
  const channel = "channel" in resolution ? resolution.channel : "PHYSICAL_PARTNER";
  return <GiftChannelProvider channel={channel}>{await qrEntry(props, resolution)}</GiftChannelProvider>;
}

async function qrEntry({ params, searchParams }: QrEntryProps, resolution: Awaited<ReturnType<typeof resolveQrState>>) {
  const { token } = await params;
  const { step, from, payment } = await searchParams;
  const locale = await getLocale();

  switch (resolution.kind) {
    case "not_found":
      notFound();

    case "blocked":
      return <BlockedPlaceholder />;

    case "expired":
      return <ExpiredPlaceholder />;

    case "suspended":
      return <SuspendedPlaceholder />;

    case "scheduled": {
      const via = await greetingSenderVia(resolution.greetingId);
      const isSender = via !== null;
      // Direct online gift: its sender, back from the bank, gets the delivery screen (QR, card, link).
      if (isSender && resolution.channel === "DIRECT_ONLINE" && payment === "return") redirect(`/gift/${encodeURIComponent(token)}`);
      if (isSender && senderAccessEnabled() && payment === "return") redirect(`${senderPagePath(resolution.greetingId)}?paid=1`);
      if (!isSender) await recordAnalyticsEvent({ eventType: "QR_SCANNED", qrCodeId: resolution.qrId }, { partnerId: resolution.partnerId });
      try {
        return await lockedGreeting(resolution.greetingId, via);
      } catch (err) {
        if (err instanceof GreetingNowOpenError) redirect(`/g/${encodeURIComponent(token)}?from=lock`);
        if (err instanceof RecipientAccessError) return <BlockedPlaceholder />;
        throw err;
      }
    }

    case "available": {
      await recordAnalyticsEvent({ eventType: "QR_SCANNED", qrCodeId: resolution.qrId }, { partnerId: resolution.partnerId });
      const price = await getDefaultProductPrice(resolution.partnerId, resolution.qrId, await displayCurrency(resolution.channel));
      const priceLabel = price ? formatMinorAmount(price.amountMinor, price.currency, locale) : null;
      return <SenderEntry publicToken={token} priceLabel={priceLabel} />;
    }

    case "draft": {
      await recordAnalyticsEvent({ eventType: "QR_SCANNED", qrCodeId: resolution.qrId }, { partnerId: resolution.partnerId });

      const cookieStore = await cookies();
      const editToken = cookieStore.get(editTokenCookieName(resolution.greetingId))?.value;
      if (!editToken) return <DraftNoAccessPlaceholder />;

      try {
        const draft = await loadDraftForEdit(resolution.greetingId, editToken);
        const price = await getDefaultProductPrice(resolution.partnerId, resolution.qrId, await displayCurrency(resolution.channel));
        const priceLabel = price ? formatMinorAmount(price.amountMinor, price.currency, locale) : null;

        const photoBySlot = [0, 1, 2].map((slot) => {
          const row = draft.content.find((c) => c.type === "photo" && c.slot === slot && c.signedUrl);
          return row ? { contentId: row.id, url: row.signedUrl! } : null;
        });
        const videoRow = draft.content.find((c) => c.type === "video" && c.signedUrl);
        const audioRow = draft.content.find((c) => c.type === "audio" && c.signedUrl);
        const textRow = draft.content.find((c) => c.type === "text");
        const musicRow = draft.content.find((c) => c.type === "music" && c.status === "READY");
        const countdownRow = draft.content.find((c) => c.type === "countdown" && c.status === "READY");
        const designRow = draft.content.find((c) => c.type === "design" && c.status === "READY");
        const backdropRow = draft.content.find((c) => c.type === "backdrop" && c.signedUrl);
        const music = parseStoredMusic(musicRow?.textValue);

        // A message is required before preview/checkout. The server refuses
        // to create an order without one anyway (lib/payments/eligibility.ts);
        // this just sends a direct link to those steps back to the message
        // step instead of showing a checkout that can only fail.
        if ((step === "preview" || step === "checkout") && !textRow?.textValue?.trim()) {
          redirect(`/g/${encodeURIComponent(token)}?step=message`);
        }

        const initial: WizardInitialState = {
          greetingId: resolution.greetingId,
          // Per draft session: a reused greeting row (expired / released draft) never restores another customer's device copy.
          backupKey: `${resolution.greetingId}.${(draft.greeting.draftStartedAt ?? draft.greeting.createdAt).getTime()}`,
          themeKey: draft.themeKey,
          message: textRow?.textValue ?? "",
          photos: photoBySlot,
          video: videoRow ? { contentId: videoRow.id, url: videoRow.signedUrl! } : null,
          audio: audioRow ? { contentId: audioRow.id, url: audioRow.signedUrl! } : null,
          music,
          // The sender's own draft (edit token checked above). Null while the provider's metadata flag is off or on any failure.
          musicMeta: await getSongMetadata(music),
          musicEmbed: musicEmbedFlags(),
          motionSound: motionSoundEnabled(),
          personalStyle: personalStyleEnabled(),
          aiWriter: writerEnabled(),
          premium: premiumExperienceFor(null),
          priceLabel,
          isTestPayments: env.PAYMENTS_PROVIDER === "TEST",
          merchantSeller: checkoutSeller(getMerchantInfo(), locale === "en" ? "en" : "ka"),
          merchantVatStatus: checkoutVatStatus(),
          schedule: draft.greeting.unlockAt ? { unlockAt: draft.greeting.unlockAt.toISOString(), timeZone: draft.greeting.unlockTimeZone ?? "Asia/Tbilisi" } : null,
          countdown: parseStoredCountdown(countdownRow?.textValue),
          design: parseStoredDesign(designRow?.textValue),
          backdrop: backdropRow ? { contentId: backdropRow.id, url: backdropRow.signedUrl! } : null,
          // Direct online gift: once paid, the checkout continues to the delivery screen instead of this URL.
          // A printed card: to the sender's private page, once that exists (SENDER_ACCESS_ENABLED).
          paidHref: resolution.channel === "DIRECT_ONLINE" ? `/gift/${encodeURIComponent(token)}` : senderAccessEnabled() ? `${senderPagePath(resolution.greetingId)}?paid=1` : undefined,
        };

        return (
          <>
            <Suspense>{signatureUiEnabled() ? <SignatureWizard initial={initial} /> : <CreationWizard initial={initial} />}</Suspense>
            {resolution.channel === "PHYSICAL_PARTNER" && draftExpiryConfig().enabled ? (
              <DraftActivityKeeper greetingId={resolution.greetingId} publicToken={token} idleMinutes={Math.max(1, Math.round(draftExpiryConfig().idleSeconds / 60))} />
            ) : null}
          </>
        );
      } catch (err) {
        // Expired while loading (an idle tab reopened): the card is AVAILABLE again, show the fresh start.
        if (err instanceof DraftExpiredError) redirect(`/g/${encodeURIComponent(token)}`);
        if (err instanceof InvalidEditTokenError) return <DraftNoAccessPlaceholder />;
        throw err;
      }
    }

    case "active": {
      const via = await greetingSenderVia(resolution.greetingId);
      const isSender = via !== null;
      const onlineSender = isSender && resolution.channel === "DIRECT_ONLINE";
      // Direct online gift: its sender, back from the bank, gets the delivery screen (QR, card, link).
      if (onlineSender && payment === "return") redirect(`/gift/${encodeURIComponent(token)}`);
      if (isSender && senderAccessEnabled() && payment === "return") redirect(`${senderPagePath(resolution.greetingId)}?paid=1`);

      // The sender viewing their own freshly-activated Greeting is not a
      // genuine recipient visit — only count RECIPIENT_VIEWED for someone
      // else (Phase 3 §14: "RECIPIENT_VIEWED occurs when ACTIVE recipient
      // experience genuinely opens").
      if (!isSender) {
        await recordAnalyticsEvent(
          { eventType: "RECIPIENT_VIEWED", qrCodeId: resolution.qrId, greetingId: resolution.greetingId },
          { partnerId: resolution.partnerId },
        );
      }

      try {
        const data = await loadActiveGreetingForRecipient(resolution.greetingId);
        const photos = data.content.filter((c) => c.type === "photo" && c.signedUrl).map((c) => ({ id: c.id, url: c.signedUrl! }));
        const videoRow = data.content.find((c) => c.type === "video" && c.signedUrl);
        const audioRow = data.content.find((c) => c.type === "audio" && c.signedUrl);
        const textRow = data.content.find((c) => c.type === "text");
        const musicRow = data.content.find((c) => c.type === "music" && c.status === "READY");
        const music = parseStoredMusic(musicRow?.textValue);
        const designRow = data.content.find((c) => c.type === "design" && c.status === "READY");
        const design = parseStoredDesign(designRow?.textValue);
        const backdropRow = data.content.find((c) => c.type === "backdrop" && c.signedUrl);
        // Only here — after loadActiveGreetingForRecipient confirmed OPEN and not suspended — is the
        // provider asked about the song: a scheduled or suspended greeting never triggers a lookup.
        const musicMeta = await getSongMetadata(music);

        return (
          <RecipientView
            greetingId={resolution.greetingId}
            themeKey={data.themeKey}
            themeVersion={data.themeVersion}
            isOriginalSender={isSender}
            content={{
              message: textRow?.textValue ?? null,
              photos,
              video: videoRow ? { url: videoRow.signedUrl! } : null,
              audio: audioRow ? { url: audioRow.signedUrl! } : null,
              music,
              musicMeta,
              countdown: data.countdown,
              design,
              backdrop: backdropRow ? { url: backdropRow.signedUrl! } : null,
            }}
            referral={process.env.RECIPIENT_REFERRAL_ENABLED === "1"}
            premium={premiumExperienceFor(data.greeting.activatedAt)}
            publicToken={reactionsEnabled() && !isSender ? token : undefined}
            senderReaction={isSender ? await reactionForThisSender(resolution.greetingId) : null}
            senderPage={isSender && senderAccessEnabled() ? senderPagePath(resolution.greetingId) : undefined}
            confirmation={via !== "link"}
            openedToken={!isSender && senderAccessEnabled() ? token : undefined}
            reactionsEnabled={reactionsEnabled()}
            sound={recipientSoundPlan({ templateId: data.themeKey, settings: data.themeKey === "create-your-own" ? design?.sound : null, activatedAt: data.greeting.activatedAt })}
            serverNow={data.serverNow.getTime()}
            arrivedFromLock={from === "lock"}
            musicEmbed={musicEmbedFlags()}
            delivery={onlineSender ? { href: `/gift/${encodeURIComponent(token)}`, label: (await getTranslations("onlineGift.delivery"))("senderLink") } : undefined}
          />
        );
      } catch (err) {
        // Resolved as open a moment ago but the database says not yet: show the lock, never an empty greeting.
        if (err instanceof GreetingLockedError) return await lockedGreeting(resolution.greetingId, via).catch(() => <BlockedPlaceholder />);
        if (err instanceof RecipientAccessError) return <BlockedPlaceholder />;
        throw err;
      }
    }
  }
}

/**
 * Scheduled Reveal: the locked envelope in the greeting's own world and a
 * countdown to the moment it opens. Gets only what may be shown before
 * unlock (lib/greetings/recipient.ts → loadScheduledGreetingShell).
 */
async function lockedGreeting(greetingId: string, via: "edit" | "link" | null) {
  const shell = await loadScheduledGreetingShell(greetingId);
  return (
    <ScheduledReveal
      themeKey={shell.themeKey}
      themeVersion={shell.themeVersion}
      unlockAt={shell.unlockAt.toISOString()}
      timeZone={shell.timeZone}
      serverNow={shell.serverNow.getTime()}
      isOriginalSender={via !== null}
      greetingId={via === "link" ? undefined : greetingId}
      senderPage={via && senderAccessEnabled() ? senderPagePath(greetingId) : undefined}
    />
  );
}

/** The configured VAT status for the checkout disclosure (display only), never from the demo profile. */
function checkoutVatStatus(): "NOT_REGISTERED" | "REGISTERED" | null {
  const info = getMerchantInfo();
  if (info.mode !== "configured") return null;
  const v = info.values.vatStatus;
  return v === "NOT_REGISTERED" || v === "REGISTERED" ? v : null;
}

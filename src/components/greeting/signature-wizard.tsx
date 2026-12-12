"use client";

import { useGiftChannel, useIsLinkGift } from "./gift-channel";
import { PersonalStylePanel } from "./personal-style-panel";
import { WritingAssistant } from "./writing-assistant";
import type { PersonalStyle } from "@/lib/designs/personal-style";
import { MarketplaceHandoff } from "./marketplace-handoff";
import type { MusicEmbedFlags } from "@/lib/music/flag";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { formatMoment } from "@/lib/greetings/moment-format";
import { BackIcon, EditIcon, ErrorIcon, PhotoIcon, PlayIcon } from "@/components/customer/icons";
import { BackButton, Brand, Dock, Mast, SealedEnvelope, SigAction, SigRoot, Steps } from "@/components/signature/chrome";
import { ThemeWorld } from "@/components/themes/theme-world";
import { deleteContentAction, finalizeUploadAction, requestUploadAction, setDesignAction, updateMessageAction, viewPreviewAction } from "@/lib/greetings/actions";
import { CUSTOM_TEMPLATE_ID } from "@/lib/templates/catalog";
import { DEFAULT_DESIGN, designAttrs, designVars, groundIsDark, openingFilm, parseDesign, type CustomDesign } from "@/lib/designs/custom-design";
import { DesignProvider } from "@/components/themes/design-context";
import { EnvelopeOrnament, StudioRoom } from "@/components/themes/studio-art";
import { normalisePhoto } from "@/lib/client/normalise-photo";
import { uploadToSignedUrl } from "@/lib/client/upload-to-signed-url";
import { DesignStudio, type Backdrop } from "./design-studio";
import { getTemplate } from "@/lib/templates/catalog";
import { roomVars } from "@/lib/templates/room";
import type { ThemeKey } from "@/lib/themes/registry";
import { getThemeWorld, worldVars } from "@/lib/themes/worlds";
import { useMediaQuery } from "@/lib/client/use-media-query";
import { greetingMessageSchema, MESSAGE_MAX_LENGTH } from "@/lib/validation/greeting-text";
import { type WizardInitialState } from "./creation-wizard";
import { clearMessageBackup, pruneDraftBackups, readMessageBackup, writeMessageBackup } from "./message-backup";
import { GreetingRenderer, type GreetingRenderContent } from "./greeting-renderer";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import { resolveSoundPlan } from "@/lib/sound/vocabulary";
import { SignatureCheckout } from "./signature-checkout";
import { SignatureCreateStep } from "./signature-create-step";
import { StudioAside } from "./studio-aside";
import { SignatureThemePicker } from "./signature-theme-picker";
import { useMediaUploads } from "./use-media-uploads";

/**
 * The sender's steps in the Signature Experience. "message" and "media" are
 * the legacy wizard's two steps, now one Create screen: links, bookmarks,
 * the server's own redirect (?step=message when a message is missing) and
 * history entries made by the old wizard all still land there.
 */
const STEPS = ["theme", "design", "create", "message", "media", "preview", "checkout"] as const;
type Step = (typeof STEPS)[number];
const CREATE_ALIASES: readonly Step[] = ["create", "message", "media"];

/** The design is kept on the device until the server has it (Create Your Own autosave). */
const designBackupKey = (backupKey: string) => `qrs:design:${backupKey}`;
function readDesignBackup(backupKey: string): CustomDesign | null {
  try {
    const raw = window.localStorage.getItem(designBackupKey(backupKey));
    return raw ? parseDesign(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
function writeDesignBackup(backupKey: string, d: CustomDesign | null) {
  try {
    if (d) window.localStorage.setItem(designBackupKey(backupKey), JSON.stringify(d));
    else window.localStorage.removeItem(designBackupKey(backupKey));
  } catch {
    /* private mode / storage full: the server copy is the record */
  }
}

/** Typing settles for this long before the draft's message is saved (only a valid, changed message is sent). */
const AUTOSAVE_MS = 1500;

function logActionError(scope: string, error: string) {
  console.error(`[${scope}]`, error);
}

/**
 * The Signature Experience sender flow (approved Final Polish design),
 * connected to the real draft: the theme is saved by updateThemeAction, the
 * message by updateMessageAction (kept on the device until the server has
 * it), attachments through the real signed-upload pipeline. Preview and
 * checkout keep production's behaviour — the recipient view is the real
 * renderer, and checkout is unchanged in this phase.
 *
 * Steps are one client-side screen each, changed through the History API
 * (Back / Android's back gesture restore the previous step) — the same model
 * as the legacy wizard (creation-wizard.tsx).
 */
export function SignatureWizard({ initial }: { initial: WizardInitialState }) {
  const marketplace = useGiftChannel() === "MARKETPLACE";
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const raw = searchParams.get("step") as Step | null;
  const step: Step = raw && STEPS.includes(raw) ? raw : "theme";
  const watching = step === "preview" && searchParams.get("view") === "recipient";
  const tm = useTranslations("wizard.message");

  const [themeKey, setThemeKey] = useState<ThemeKey>(initial.themeKey);
  const [message, setMessage] = useState(initial.message);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savedMessageRef = useRef(initial.message);
  const media = useMediaUploads(initial.greetingId, initial);
  const [music, setMusic] = useState(initial.music ?? null);
  const [musicMeta, setMusicMeta] = useState(initial.musicMeta ?? null);
  const [schedule, setSchedule] = useState(initial.schedule ?? null);
  const [countdown, setCountdown] = useState(initial.countdown ?? null);
  // Create Your Own: the sender's design (server copy; a newer unsaved copy on this device wins) and its background photo.
  const [design, setDesignState] = useState<CustomDesign>(initial.design ?? DEFAULT_DESIGN);
  const [backdrop, setBackdrop] = useState<Backdrop>(initial.backdrop ?? null);
  useEffect(() => {
    pruneDraftBackups(initial.greetingId, initial.backupKey);
    const local = readDesignBackup(initial.backupKey);
    if (local && JSON.stringify(local) !== JSON.stringify(initial.design)) setDesignState(local);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setDesign = useCallback(
    (d: CustomDesign) => {
      setDesignState(d);
      writeDesignBackup(initial.backupKey, d);
    },
    [initial.backupKey],
  );
  const saveDesign = useCallback(
    async (d: CustomDesign) => {
      const result = await setDesignAction(initial.greetingId, d).catch(() => null);
      if (!result?.ok) {
        if (result) logActionError("setDesign", result.error);
        return false;
      }
      const local = readDesignBackup(initial.backupKey);
      if (local && JSON.stringify(local) === JSON.stringify(d)) writeDesignBackup(initial.backupKey, null);
      return true;
    },
    [initial.greetingId, initial.backupKey],
  );
  const uploadBackdrop = useCallback(
    async (file: File, onProgress: (f: number) => void): Promise<Backdrop> => {
      const body = await normalisePhoto(file);
      const req = await requestUploadAction(initial.greetingId, { type: "backdrop", slot: 0, mimeType: body.type || file.type, sizeBytes: body.size });
      if (!req.ok) throw new Error(req.error);
      await uploadToSignedUrl(req.data.uploadUrl, body, onProgress);
      const fin = await finalizeUploadAction(initial.greetingId, req.data.contentId);
      if (!fin.ok) throw new Error(fin.error);
      return { contentId: req.data.contentId, url: fin.data.signedUrl };
    },
    [initial.greetingId],
  );
  const removeBackdrop = useCallback(
    async (b: NonNullable<Backdrop>) => {
      if (b.contentId) await deleteContentAction(initial.greetingId, b.contentId).catch(() => null);
    },
    [initial.greetingId],
  );
  const isCustom = themeKey === CUSTOM_TEMPLATE_ID;
  // Personal style (any world): kept in the design document's `style`, saved once the sender pauses.
  const styleTimer = useRef<number | undefined>(undefined);
  const changeStyle = useCallback(
    (style: PersonalStyle) => {
      const next = { ...design, style };
      setDesign(next);
      window.clearTimeout(styleTimer.current);
      styleTimer.current = window.setTimeout(() => void saveDesign(next), 700);
    },
    [design, setDesign, saveDesign],
  );
  /** Desktop studio: the live world beside the letter (never mounted on phones). */
  const wide = useMediaQuery("(min-width: 1024px)");

  const goToStep = useCallback(
    (next: Step, params: Record<string, string> = {}) => {
      const search = new URLSearchParams(window.location.search);
      search.set("step", next);
      search.delete("payment");
      search.delete("view");
      for (const [k, v] of Object.entries(params)) search.set(k, v);
      window.history.pushState(null, "", `${pathname}?${search.toString()}`);
    },
    [pathname],
  );

  // Each step is a new screen: start it at the top.
  const firstStepRef = useRef(true);
  useEffect(() => {
    if (firstStepRef.current) {
      firstStepRef.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
  }, [step, watching]);

  // A message typed but never saved (the tab was discarded while the sender
  // was in another app) comes back from the device's copy — on the steps
  // before Preview. From Preview on, the server's copy is what's shown and
  // activated, so the two can never differ.
  useEffect(() => {
    if (step !== "theme" && !CREATE_ALIASES.includes(step)) return;
    const backup = readMessageBackup(initial.backupKey);
    if (backup !== null && backup !== initial.message) setMessage(backup);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveMessage = useCallback(
    async (value: string) => {
      const result = await updateMessageAction(initial.greetingId, value).catch(() => null);
      if (!result?.ok) {
        if (result) logActionError("updateMessage", result.error);
        return false;
      }
      savedMessageRef.current = value;
      // Only forget the device's copy if it still says what the server now has.
      if (readMessageBackup(initial.backupKey) === value) clearMessageBackup(initial.backupKey);
      return true;
    },
    [initial.greetingId, initial.backupKey],
  );

  const changeMessage = useCallback(
    (value: string) => {
      setMessage(value);
      writeMessageBackup(initial.backupKey, value);
    },
    [initial.backupKey],
  );

  // Draft autosave: a valid, changed message reaches the server once typing settles, so the
  // draft holds it even if the sender never presses Continue (another device, a cleared browser).
  useEffect(() => {
    if (message === savedMessageRef.current || !greetingMessageSchema.safeParse(message).success) return;
    const timer = window.setTimeout(() => void saveMessage(message), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [message, saveMessage]);

  /** Create → Preview: the letter is required; removals are committed and the message saved before Preview reads them. */
  const continueFromCreate = useCallback(async () => {
    const trimmed = message.trim();
    if (!trimmed) return setMessageError(tm("errorEmpty"));
    if (trimmed.length > MESSAGE_MAX_LENGTH) return setMessageError(tm("errorTooLong", { limit: MESSAGE_MAX_LENGTH }));
    if (!greetingMessageSchema.safeParse(message).success) return setMessageError(tm("errorEmpty"));
    setMessageError(null);
    setSaving(true);
    const removed = await media.flushRemovals();
    const saved = removed && (message === savedMessageRef.current || (await saveMessage(message)));
    setSaving(false);
    if (!removed) return;
    if (!saved) return setMessageError(tm("errorSave"));
    goToStep("preview");
  }, [message, media, saveMessage, goToStep, tm]);

  const leaveCreate = useCallback(
    (to: Step) => {
      void media.flushRemovals();
      goToStep(to);
    },
    [media, goToStep],
  );

  const content: GreetingRenderContent = {
    message: message.trim() || null,
    ...media.content,
    music,
    musicMeta,
    countdown,
    ...(isCustom ? { design, backdrop: backdrop ? { url: backdrop.url } : null } : initial.personalStyle && design.style ? { design } : {}),
  };

  const withDesign = (node: React.ReactNode) => (
    <DesignProvider design={design} backdropUrl={backdrop?.url ?? null}>
      {node}
    </DesignProvider>
  );

  if (step === "design") {
    return withDesign(
      <SigRoot>
        <main className="sig-page cy-page">
          <Mast start={<BackButton onClick={() => goToStep("theme")} />} />
          <DesignStudio
            design={design}
            onChange={setDesign}
            backdrop={backdrop}
            onBackdropChange={setBackdrop}
            content={content}
            save={saveDesign}
            uploadBackdrop={uploadBackdrop}
            removeBackdrop={removeBackdrop}
            onContinue={() => goToStep("create")}
            musicEmbed={initial.musicEmbed}
            motionSound={!!initial.motionSound}
            personalStyle={!!initial.personalStyle}
          />
        </main>
      </SigRoot>,
    );
  }

  if (step === "checkout") {
    return withDesign(
      <SigRoot>
        <main className="sig-page">
          <Mast start={<BackButton onClick={() => goToStep("preview")} testId="checkout-back-to-preview" />} />
          {marketplace ? (
            <MarketplaceHandoff onBackToPreview={() => goToStep("preview")} />
          ) : (
            <SignatureCheckout
              greetingId={initial.greetingId}
              paidHref={initial.paidHref}
              isTestPayments={initial.isTestPayments}
              merchantSeller={initial.merchantSeller}
              merchantVatStatus={initial.merchantVatStatus}
              themeKey={themeKey}
              content={content}
              onBackToPreview={() => goToStep("preview")}
              onEdit={() => goToStep("create")}
            />
          )}
        </main>
      </SigRoot>,
    );
  }

  if (watching) {
    // "See it as the recipient": the real renderer, exactly what they'll receive; its own Activate waits at the ending.
    return withDesign(
      <SignatureWatch
        themeKey={themeKey}
        content={content}
        priceLabel={initial.priceLabel}
        musicEmbed={initial.musicEmbed}
        motionSound={!!initial.motionSound}
        premium={!!initial.premium}
        onClose={() => goToStep("preview")}
        onEdit={() => goToStep("create")}
        onCheckout={() => goToStep("checkout")}
      />,
    );
  }

  return withDesign(
    <SigRoot>
      <main className="sig-page" data-studio={(step !== "theme" && step !== "preview") || undefined}>
        {step === "theme" ? (
          <>
            <Mast start={<Brand />} />
            <StepRow step="theme" />
            <SignatureThemePicker
              greetingId={initial.greetingId}
              selected={themeKey}
              onSelect={setThemeKey}
              onContinue={() => goToStep("create")}
              onCustomize={() => goToStep("design")}
            />
          </>
        ) : step === "preview" ? (
          <>
            <Mast start={<BackButton onClick={() => goToStep("create")} />} />
            <StepRow step="preview" />
            <SignaturePreview
              greetingId={initial.greetingId}
              themeKey={themeKey}
              content={content}
              schedule={schedule}
              priceLabel={initial.priceLabel}
              onWatch={() => goToStep("preview", { view: "recipient" })}
              onEditText={() => goToStep("create")}
              onEditDesign={() => goToStep(isCustom ? "design" : "theme")}
              onCheckout={() => goToStep("checkout")}
            />
          </>
        ) : (
          <>
            <Mast start={<BackButton onClick={() => leaveCreate(isCustom ? "design" : "theme")} />} />
            <StepRow step="create" />
            <div className="sig-studio">
              <div className="sig-studio__main">
                <SignatureCreateStep
                  themeKey={themeKey}
                  message={message}
                  onMessageChange={changeMessage}
                  limit={MESSAGE_MAX_LENGTH}
                  messageError={messageError}
                  onClearError={() => setMessageError(null)}
                  media={media}
                  saving={saving}
                  onContinue={() => void continueFromCreate()}
                  greetingId={initial.greetingId}
                  music={music}
                  musicMeta={musicMeta}
                  onMusicChange={(next, meta) => {
                    setMusic(next);
                    setMusicMeta(meta);
                  }}
                  schedule={schedule}
                  onScheduleChange={setSchedule}
                  countdown={countdown}
                  onCountdownChange={setCountdown}
                  writer={initial.aiWriter ? <WritingAssistant greetingId={initial.greetingId} message={message} onInsert={changeMessage} limit={MESSAGE_MAX_LENGTH} /> : undefined}
                  personalize={
                    initial.personalStyle ? (
                      <PersonalStylePanel
                        themeKey={isCustom ? (design.letter.world ?? themeKey) : themeKey}
                        message={message}
                        value={design.style}
                        onChange={changeStyle}
                        photos={media.content.photos}
                        ownFont={!isCustom}
                        preview={!wide}
                      />
                    ) : undefined
                  }
                />
              </div>
              {wide && <StudioAside themeKey={themeKey} content={content} textStyle={initial.personalStyle ? design.style : undefined} adaptive={!!initial.premium} />}
            </div>
          </>
        )}
      </main>
    </SigRoot>,
  );
}

function StepRow({ step }: { step: "theme" | "create" | "preview" }) {
  return (
    <div className="sig-steprow">
      <Steps step={step} />
    </div>
  );
}

/**
 * Preview in the Signature Experience: the recipient's room in miniature
 * with the sealed envelope (a tap opens the real recipient view), what the
 * greeting holds, quick ways back to each part, and Activate at the server's
 * price. PREVIEW_VIEWED is recorded once, here.
 */
function SignaturePreview({
  greetingId,
  themeKey,
  content,
  schedule,
  priceLabel,
  onWatch,
  onEditText,
  onEditDesign,
  onCheckout,
}: {
  greetingId: string;
  themeKey: ThemeKey;
  content: GreetingRenderContent;
  schedule: { unlockAt: string; timeZone: string } | null;
  priceLabel: string | null;
  onWatch: () => void;
  onEditText: () => void;
  onEditDesign: () => void;
  onCheckout: () => void;
}) {
  const t = useTranslations("wizard.preview");
  const ts = useTranslations("wizard.sig");
  const linkGift = useIsLinkGift();
  const recordedRef = useRef(false);
  useEffect(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    void viewPreviewAction(greetingId);
  }, [greetingId]);

  const template = getTemplate(themeKey)!;
  const studio = themeKey === CUSTOM_TEMPLATE_ID && content.design ? content.design : null;
  const roomStyle = { ...roomVars(template.spec.room), ...worldVars(getThemeWorld(themeKey)), ...(studio && designVars(studio)) } as CSSProperties;
  const items = [
    content.message ? ts("itemsText") : null,
    content.photos.length ? ts("itemsPhotos", { count: content.photos.length }) : null,
    content.video ? ts("itemsVideo") : null,
    content.audio ? ts("itemsVoice") : null,
    content.music ? ts("itemsMusic") : null,
    content.countdown ? ts("itemsCountdown") : null,
  ].filter(Boolean) as string[];
  const locale = useLocale();
  const opens = schedule ? formatMoment(schedule.unlockAt, schedule.timeZone, locale) : null;

  return (
    <div className="flex flex-1 flex-col" data-testid="preview-step">
      <h1 className="sig-title">{ts("previewTitle")}</h1>
      <p className="sig-sub">{ts(linkGift ? "previewLedeOnline" : "previewLede")}</p>

      {/* The recipient's room in miniature, the stationery envelope inside it. */}
      <button
        type="button"
        className="sig-window"
        style={roomStyle}
        {...(studio && designAttrs(studio, !!content.backdrop))}
        data-room={(studio ? groundIsDark(studio) : template.spec.room.dark) ? "dark" : "light"}
        data-composition={template.spec.composition}
        onClick={onWatch}
        data-testid="preview-watch"
      >
        {studio && <StudioRoom />}
        <SealedEnvelope small ornament={studio ? <EnvelopeOrnament /> : undefined} />
        <span className="sig-window__cta">
          <PlayIcon size={14} weight="fill" aria-hidden />
          {ts("watch")}
        </span>
      </button>
      <p className="sig-contents" data-testid="preview-contents">
        {ts("contents", { items: items.join(" · ") })}
      </p>
      {opens && (
        <p className="sig-contents sig-contents--opens" data-testid="preview-opens">
          {ts("opensOn", { day: opens.day, time: opens.time, zone: opens.zone })}
        </p>
      )}

      <nav className="sig-edits" aria-label={ts("editNav")}>
        <button type="button" onClick={onEditText} data-testid="preview-edit">
          <EditIcon size={16} aria-hidden />
          {ts("editText")}
        </button>
        <button type="button" onClick={onEditText} data-testid="preview-edit-media">
          <PhotoIcon size={16} aria-hidden />
          {ts("editMedia")}
        </button>
        <button type="button" onClick={onEditDesign} data-testid="preview-edit-design">
          <span className="sig-edits__swatch" aria-hidden>
            <ThemeWorld themeKey={themeKey} message="" near={false} className="sig-edits__world" />
          </span>
          {ts("editDesign")}
        </button>
      </nav>

      <Dock>
        {priceLabel ? (
          <SigAction onClick={onCheckout} testId="preview-activate-cta">
            {t("activate", { price: priceLabel })}
          </SigAction>
        ) : (
          <p className="sig-notice" role="alert" data-testid="preview-price-unavailable">
            <ErrorIcon size={16} weight="fill" aria-hidden />
            {t("priceUnavailable")}
          </p>
        )}
      </Dock>
    </div>
  );
}

/**
 * "See it as the recipient": the real renderer, full screen in the world's
 * room — no app bars around it, so the sender sees exactly the recipient's
 * screen. A close control floats at the top; at the ending, once its finale
 * rests, Activate arrives in the room's own button style beside Edit.
 * PREVIEW_VIEWED was already recorded by the Preview screen in front of this.
 */
function SignatureWatch({
  themeKey,
  content,
  priceLabel,
  musicEmbed,
  motionSound,
  premium,
  onClose,
  onEdit,
  onCheckout,
}: {
  themeKey: ThemeKey;
  content: GreetingRenderContent;
  priceLabel: string | null;
  musicEmbed?: MusicEmbedFlags;
  motionSound: boolean;
  premium: boolean;
  onClose: () => void;
  onEdit: () => void;
  onCheckout: () => void;
}) {
  const t = useTranslations("wizard.preview");
  const tc = useTranslations("wizard.checkout");
  const linkGift = useIsLinkGift();
  // The same C3 opening the recipient gets (no analytics: the interlude only loads its own assets).
  const film = themeKey === CUSTOM_TEMPLATE_ID ? openingFilm(content.design) : { key: themeKey, variant: "C3" as const };
  const opening = useC3Opening(film?.key ?? themeKey, content.photos, film?.variant, film?.palette);
  return (
    <GreetingRenderer
      themeKey={themeKey}
      content={content}
      mode="preview"
      musicEmbed={musicEmbed}
      premium={premium}
      openingInterlude={film ? opening : undefined}
      // The sender hears exactly what the recipient will (a new greeting is never legacy).
      sound={resolveSoundPlan({ enabled: motionSound, templateId: themeKey, settings: themeKey === CUSTOM_TEMPLATE_ID ? content.design?.sound : null, legacy: false })}
      chrome={
        <button type="button" onClick={onClose} aria-label={tc("backToPreview")} className="reveal__ghost reveal__ghost--chip" data-testid="preview-close">
          <BackIcon size={16} aria-hidden />
          <span>{t("viewingAs")}</span>
        </button>
      }
      senderControls={
        <div className="flex w-full flex-col gap-2" data-testid="preview-sender-controls">
          {priceLabel ? (
            <>
              <p className="reveal__hint">{t(linkGift ? "readyBodyOnline" : "readyBody")}</p>
              <div className="flex gap-2">
                <button type="button" onClick={onEdit} className="reveal__ghost reveal__ghost--edit" data-testid="preview-edit">
                  {t("editShort")}
                </button>
                <button type="button" onClick={onCheckout} className="reveal__primary flex-1" data-testid="preview-activate-cta">
                  {t("activate", { price: priceLabel })}
                </button>
              </div>
            </>
          ) : (
            <p className="reveal__hint" role="alert" data-testid="preview-price-unavailable">
              {t("priceUnavailable")}
            </p>
          )}
        </div>
      }
    />
  );
}

import { z } from "zod";

/**
 * Growth funnel (2026-12-10, docs/growth/): top-of-funnel events a BROWSER
 * reports through POST /api/funnel. Anonymous: no ids, no cookie, no IP, no
 * text — only these closed enums. Creation, preview, checkout and payment are
 * the server events below.
 */
const funnelSurface = z.enum(["emotions", "demo", "recipient"]);
const funnelLocale = z.enum(["ka", "en"]);
const funnelOccasion = z.enum(["love", "birthday", "anniversary", "newyear", "thanks", "wedding"]);
const funnelTheme = z.enum(["romantic", "birthday", "wedding", "celebration", "elegant", "minimal", "luxury-vintage", "sakura-dream", "create-your-own"]);
const publicFunnelEvents = [
  z.object({ eventType: z.literal("LANDING_VIEWED"), surface: funnelSurface, locale: funnelLocale }).strict(),
  z
    .object({ eventType: z.literal("DEMO_OPENED"), surface: funnelSurface, locale: funnelLocale, occasion: funnelOccasion.optional(), theme: funnelTheme.optional() })
    .strict(),
  z.object({ eventType: z.literal("REFERRAL_CLICKED"), surface: funnelSurface, locale: funnelLocale }).strict(),
] as const;

/** The only events a browser may report. */
export const publicFunnelEventSchema = z.discriminatedUnion("eventType", publicFunnelEvents);
export type PublicFunnelEvent = z.infer<typeof publicFunnelEventSchema>;

/**
 * Closed set of analytics events with a typed metadata shape per event, so it
 * is structurally impossible for a caller to accidentally pass greeting text,
 * a storage key/URL, payment provider details, or any other private content
 * into analytics — the union only has fields for counts/ids/durations, never
 * free-text content fields.
 *
 * This is the authoritative V1 commercial funnel (Phase 0.5 §8, extended by
 * the pilot-readiness pass's Phase 6 with THEME_SELECTED/CONTENT_CREATED —
 * the two stages between CREATION_STARTED and MEDIA_UPLOADED/PREVIEW_VIEWED
 * that were being created in the DB but never recorded as funnel events):
 *
 *   QR_GENERATED    -> QR_DISTRIBUTED  -> QR_SCANNED -> CREATION_STARTED
 *   -> THEME_SELECTED -> CONTENT_CREATED -> MEDIA_UPLOADED -> PREVIEW_VIEWED
 *   -> CHECKOUT_STARTED -> PAYMENT_SUCCEEDED -> QR_ACTIVATED
 *   -> RECIPIENT_VIEWED -> CONTENT_PLAYED
 *
 * QR_GENERATED and QR_DISTRIBUTED are NOT the same event: a QR batch being
 * created (QR_GENERATED) does not mean the physical cards have left the
 * building yet. QR_DISTRIBUTED is a separate, later, partner/admin-confirmed
 * event — never inferred automatically from batch creation.
 */
export const analyticsEventSchema = z.discriminatedUnion("eventType", [
  z.object({ eventType: z.literal("QR_GENERATED"), qrBatchId: z.uuid(), quantity: z.number().int().positive() }),
  z.object({ eventType: z.literal("QR_DISTRIBUTED"), qrCodeId: z.uuid() }),
  z.object({ eventType: z.literal("QR_SCANNED"), qrCodeId: z.uuid() }),
  z.object({ eventType: z.literal("CREATION_STARTED"), qrCodeId: z.uuid(), greetingId: z.uuid() }),
  z.object({ eventType: z.literal("THEME_SELECTED"), greetingId: z.uuid() }),
  z.object({ eventType: z.literal("CONTENT_CREATED"), greetingId: z.uuid() }),
  z.object({
    eventType: z.literal("MEDIA_UPLOADED"),
    greetingId: z.uuid(),
    contentType: z.enum(["photo", "video", "audio"]),
  }),
  z.object({ eventType: z.literal("PREVIEW_VIEWED"), greetingId: z.uuid() }),
  z.object({ eventType: z.literal("CHECKOUT_STARTED"), greetingId: z.uuid(), orderId: z.uuid() }),
  z.object({ eventType: z.literal("PAYMENT_SUCCEEDED"), orderId: z.uuid(), greetingId: z.uuid() }),
  z.object({ eventType: z.literal("QR_ACTIVATED"), qrCodeId: z.uuid(), greetingId: z.uuid() }),
  z.object({ eventType: z.literal("RECIPIENT_VIEWED"), qrCodeId: z.uuid(), greetingId: z.uuid() }),
  z.object({
    eventType: z.literal("CONTENT_PLAYED"),
    greetingId: z.uuid(),
    contentType: z.enum(["photo", "video", "audio"]),
  }),
  z.object({ eventType: z.literal("GREETING_REPORTED"), greetingId: z.uuid() }),
  ...publicFunnelEvents,
]);

export type AnalyticsEventInput = z.infer<typeof analyticsEventSchema>;

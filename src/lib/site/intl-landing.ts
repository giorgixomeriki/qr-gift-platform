import "server-only";
import type { FactToken } from "@/lib/site/inline";

/**
 * /en/digital-greetings — the international landing for the direct online
 * gift (docs/international/INTERNATIONAL_LAUNCH_PLAN.md). English only, so its
 * copy lives here rather than in messages/site (which must stay KA/EN
 * symmetric). Rendered on the server only.
 *
 * OFF unless INTERNATIONAL_LANDING_ENABLED=1: switch it on only once foreign
 * cards are confirmed for the merchant agreement (INTERNATIONAL_PAYMENTS.md) —
 * the page invites international visitors to pay, so it must not go live
 * before they can. Product limits come from lib/site/facts.ts ({fact}
 * placeholders), never hardcoded; the price from the live pricing row.
 * Nothing here mentions features that are not live.
 */
export function intlLandingEnabled(): boolean {
  return process.env.INTERNATIONAL_LANDING_ENABLED === "1";
}

/** Optional link to the Etsy shop: shown only when set (after the shop exists and the owner approves). */
export function etsyShopUrl(): string | null {
  const v = process.env.ETSY_SHOP_URL?.trim();
  return v && /^https:\/\/(www\.)?etsy\.com\//.test(v) ? v : null;
}

export const DESIGNS = [
  { key: "romantic", name: "Romantic" },
  { key: "luxury-vintage", name: "Luxury Vintage" },
  { key: "sakura-dream", name: "Sakura Dream" },
  { key: "birthday", name: "Birthday" },
  { key: "wedding", name: "Wedding" },
  { key: "elegant", name: "Elegant" },
  { key: "celebration", name: "Celebration" },
  { key: "minimal", name: "Minimal" },
] as const;

export const copy = {
  metaTitle: "Digital greeting cards that open like a letter · QR STARR",
  metaDescription: "Write a personal letter, add photos, a video, your voice and a song, and choose a design. They open it on their phone: a sealed envelope, then your words. No app needed.",
  ogAlt: "Three QR STARR greetings on phones: sealed envelopes in different designs",
  hero: {
    eyebrow: "Digital greetings, made in Tbilisi",
    title: "Your words, sealed in an envelope.",
    titleAccent: "Opened on their phone.",
    lead: "A personal greeting for someone far away, or close by: your letter, photos, a video and your voice, in a design that opens like the real thing. Send it as a link, or print the card and tuck it into a gift.",
    primary: "Create your greeting",
    secondary: "See the designs",
    assurances: ["No app or account for them", "Preview before you pay", "A link, a QR code and a printable card"],
    visualAlt: "A sealed QR STARR envelope on a phone, ready to open",
  },
  steps: {
    eyebrow: "How it works",
    title: "Three steps, a few minutes",
    items: [
      {
        title: "Write it",
        body: "Your message, up to {messageMaxLength} characters. Add up to {photoCount} photos, a video, a voice note and a song link, if you like.",
      },
      {
        title: "Choose how it opens",
        body: "Pick one of {themeCount} designs, each with its own envelope and opening. See it exactly as they will, before you pay.",
      },
      {
        title: "Send it your way",
        body: "You get a private link, a QR code and a printable card. Message the link, or print the card for a gift. You can also choose the day it opens.",
      },
    ],
  },
  designs: {
    eyebrow: "The designs",
    title: "Every design is a small world",
    lead: "Each one has its own envelope, seal, colors and opening. Shown with sample text.",
  },
  holds: {
    eyebrow: "Inside the envelope",
    title: "More than a card can carry",
    items: [
      {
        title: "A letter",
        body: "Up to {messageMaxLength} characters, set beautifully in the design you choose.",
      },
      {
        title: "Photos",
        body: "Up to {photoCount} photos, as prints they can look through.",
      },
      {
        title: "A video",
        body: "One video, up to {videoMaxMb} MB: a toast, a wave, a song.",
      },
      {
        title: "Your voice",
        body: "Record up to {voiceMaxSeconds} seconds right in the browser.",
      },
      {
        title: "A song",
        body: "Add a YouTube or Spotify link to play alongside your words.",
      },
      {
        title: "A day to open",
        body: "Optional: it stays sealed, with a countdown, until the day you choose.",
      },
    ],
  },
  distance: {
    eyebrow: "Across any distance",
    title: "For the birthday you can't be at",
    body: "When you can't be there, send something that feels like you: your voice, the photos you chose, and an envelope they get to open themselves. It arrives the moment you send the link, or on the day you choose.",
  },
  pricing: {
    eyebrow: "Price",
    title: "One greeting, one price",
    perGreeting: "per greeting, paid once after you preview it",
    currencyNote: "Charged in Georgian lari (GEL). Your card issuer converts it to your currency and may add its own fee.",
    /** Shown instead of currencyNote while MULTICURRENCY_ENABLED=1. */
    currencyNoteMulti: "Charged exactly as shown, in the currency you choose: GEL, USD or EUR. One-time payment, no subscription. If your card is in another currency, your card issuer converts it and may add its own fee.",
    included: ["Everything above, in any design", "Link, QR code and printable card", "No subscription and no account"],
    unavailable: "The price is shown when you start your greeting.",
  },
  faq: {
    title: "Questions",
    items: [
      {
        q: "Does the recipient need an app?",
        a: "No. They open the link, or scan the QR code with their phone camera, and the greeting opens in the browser.",
      },
      {
        q: "Can I see it before paying?",
        a: "Yes. The preview shows the greeting exactly as they will see it. You pay only when you are happy with it.",
      },
      {
        q: "Can I change it after paying?",
        a: "No: once it is activated it can't be edited, so the preview is your final check. Before paying you can change everything.",
      },
      {
        q: "Is it private?",
        a: "Only people with the link or QR code can open it, and it is never listed or indexed. There is no password, so share it only with the person it is for.",
      },
      {
        q: "Do I need an account?",
        a: "No. Editing access stays on the device and browser you started on, for {editAccessDays} days, until you pay.",
      },
      {
        q: "Is there a physical product?",
        a: "No, it is a digital greeting. You can print the card yourself on any printer.",
      },
    ],
  },
  finale: {
    title: "Say it properly, wherever they are.",
    primary: "Create your greeting",
    etsy: "Prefer to order on Etsy?",
    etsyLink: "Visit our Etsy shop",
  },
} as const;

/** Replace {fact} tokens with product facts. Unknown tokens are left visible so a test can catch them. */
export function withFacts(text: string, facts: Record<FactToken, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in facts ? facts[k as FactToken] : m));
}

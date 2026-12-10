import "server-only";
import type { Locale } from "@/lib/i18n/config";

/**
 * "The World of Emotions" — the emotional landing for the direct online gift
 * (docs/growth/WORLD_OF_EMOTIONS_2026-12-10.md). PROTOTYPE, owner review.
 *
 * OFF unless EMOTIONS_LANDING_ENABLED=1 (404 otherwise). While a prototype it
 * is also noindex and left out of sitemap.xml; flipping that is a separate,
 * owner-approved change. Every CTA goes to the existing /gift start page and
 * the demo plays the real GreetingRenderer with sample content in the
 * browser: no new purchase path, no greeting is created, nothing is stored.
 */
export function emotionsLandingEnabled(): boolean {
  return process.env.EMOTIONS_LANDING_ENABLED === "1";
}

/**
 * The approved USD/EUR online prices (owner brief 2026-12-10), shown next to
 * the GEL price only when EMOTIONS_INTL_PRICES=1 — i.e. only once the
 * separate multicurrency work can actually charge them. GEL always comes
 * from the live pricing row, never from here.
 */
export function intlDisplayPrices(): string[] {
  return process.env.EMOTIONS_INTL_PRICES === "1" ? ["$4.99", "€4.99"] : [];
}

/**
 * Local prototype only: a GEL price (minor units) to show when no database is
 * reachable. Ignored in production builds, which show the live row or nothing.
 */
export function prototypePriceMinor(): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const v = Number(process.env.EMOTIONS_PROTOTYPE_PRICE_MINOR);
  return Number.isInteger(v) && v > 0 ? v : null;
}

export const OCCASION_KEYS = ["love", "birthday", "anniversary", "newyear", "thanks", "wedding"] as const;
export type OccasionKey = (typeof OCCASION_KEYS)[number];

/** Existing launch designs that suit each occasion, best first, plus a sample photo (public/site/photos). */
export const OCCASIONS: Record<OccasionKey, { themes: string[]; photo: string }> = {
  love: { themes: ["romantic", "luxury-vintage", "sakura-dream"], photo: "occasion-love" },
  birthday: { themes: ["birthday", "celebration", "minimal"], photo: "occasion-birthday" },
  anniversary: { themes: ["romantic", "elegant", "wedding"], photo: "keepsake-hug" },
  newyear: { themes: ["elegant", "celebration", "luxury-vintage"], photo: "gift-wrapping" },
  thanks: { themes: ["minimal", "elegant", "sakura-dream"], photo: "bouquet-peonies" },
  wedding: { themes: ["wedding", "elegant", "romantic"], photo: "occasion-wedding" },
};

const en = {
  metaTitle: "Personalized digital greeting cards that open like a letter · QR STARR",
  metaDescription:
    "Some feelings deserve more than words. Create a personal digital greeting with your letter, photos, video, voice and music, preview it free, and pay once only when you send it.",
  hero: {
    eyebrow: "The World of Emotions",
    title: "Some feelings deserve",
    titleAccent: "more than words.",
    lead: "Turn your words, photos, voice and music into a greeting that opens like a letter on their phone, in seconds.",
    create: "Create a gift",
    demo: "Try the demo",
    priceLine: "{price} · one-time payment, only when you activate",
    priceUnavailable: "One-time payment, only when you activate",
    intlNote: "Also {prices}",
  },
  occasions: {
    title: "What's the occasion?",
    lead: "Optional. Pick one and we'll suggest designs that fit, then show you a real sample.",
    labels: { love: "Love", birthday: "Birthday", anniversary: "Anniversary", newyear: "New Year & Christmas", thanks: "Thank you", wedding: "Wedding" },
    preview: "Preview",
    suggested: "Suggested designs",
  },
  benefits: {
    title: "Made in minutes. Remembered much longer.",
    items: [
      { title: "Create and preview for free", body: "See exactly what they will see. You pay only when you are happy and activate it." },
      { title: "Instant delivery", body: "A private link and a QR code the moment you activate, ready to send anywhere." },
      { title: "Truly personal", body: "Your letter, photos, a video, your voice and a song, in a design you chose." },
      { title: "Printable QR card", body: "Print the card at home and hand it over with flowers or a gift." },
      { title: "One-time payment", body: "No subscription, and no app for them to install." },
    ],
  },
  faq: {
    title: "Good to know",
    items: [
      { q: "Do I pay before I see it?", a: "No. You create the greeting and watch it exactly as the recipient will. Payment comes last, when you activate it." },
      { q: "How does the recipient open it?", a: "With the link or by scanning the QR code. It opens in the phone's browser: first a sealed envelope, then your words." },
      { q: "Is my greeting private?", a: "Yes. Every greeting has its own unguessable address and is never shown in search results." },
    ],
  },
  closing: { title: "Your words. Their moment.", create: "Create a gift" },
  demo: {
    close: "Close the demo",
    sampleNote: "This was a sample greeting.",
    createOwn: "Create your own gift",
    loading: "Opening the envelope…",
  },
  samples: {
    love: "Some days I just want to stop and tell you: you are the best thing that has ever happened to me.",
    birthday: "Happy birthday! May this year bring you as much light as you bring to everyone around you.",
    anniversary: "Another year of us. Thank you for every ordinary day that became special because you were in it.",
    newyear: "Happy New Year! Thank you for this year. May the next one be even warmer.",
    thanks: "Thank you, for everything you did and for the way you did it.",
    wedding: "Congratulations on your wedding! Wishing you a lifetime of love, laughter and quiet mornings together.",
  } satisfies Record<OccasionKey, string>,
};

export type EmotionsCopy = typeof en;

/** Georgian: drafted 2026-12-10, needs the owner's language review before any release. */
const ka: EmotionsCopy = {
  metaTitle: "პერსონალური ციფრული მილოცვა, რომელიც წერილივით იხსნება · QR STARR",
  metaDescription:
    "ზოგი გრძნობა სიტყვებზე მეტს იმსახურებს. შექმენი პერსონალური ციფრული მილოცვა წერილით, ფოტოებით, ვიდეოთი, ხმითა და მუსიკით, ნახე უფასოდ და გადაიხადე ერთხელ, მხოლოდ გაგზავნისას.",
  hero: {
    eyebrow: "ემოციების სამყარო",
    title: "ზოგი გრძნობა",
    titleAccent: "სიტყვებზე მეტს იმსახურებს.",
    lead: "აქციე შენი სიტყვები, ფოტოები, ხმა და მუსიკა მილოცვად, რომელიც მის ტელეფონზე წერილივით იხსნება, წამებში.",
    create: "შექმენი საჩუქარი",
    demo: "ნახე დემო",
    priceLine: "{price} · ერთჯერადი გადახდა, მხოლოდ გააქტიურებისას",
    priceUnavailable: "ერთჯერადი გადახდა, მხოლოდ გააქტიურებისას",
    intlNote: "ასევე {prices}",
  },
  occasions: {
    title: "რა შემთხვევაა?",
    lead: "არასავალდებულოა. აირჩიე და შეგირჩევთ შესაფერის დიზაინებს, შემდეგ კი ნამდვილ ნიმუშს გაჩვენებთ.",
    labels: { love: "სიყვარული", birthday: "დაბადების დღე", anniversary: "წლისთავი", newyear: "ახალი წელი და შობა", thanks: "მადლობა", wedding: "ქორწილი" },
    preview: "ნახვა",
    suggested: "შემოთავაზებული დიზაინები",
  },
  benefits: {
    title: "იქმნება წუთებში. ახსოვთ გაცილებით დიდხანს.",
    items: [
      { title: "შექმენი და ნახე უფასოდ", body: "ნახე ზუსტად ის, რასაც მიმღები დაინახავს. გადაიხდი მხოლოდ მაშინ, როცა კმაყოფილი იქნები და გააქტიურებ." },
      { title: "მყისიერი მიწოდება", body: "პირადი ბმული და QR კოდი გააქტიურებისთანავე, ნებისმიერ ადგილას გასაგზავნად." },
      { title: "ნამდვილად პერსონალური", body: "შენი წერილი, ფოტოები, ვიდეო, შენი ხმა და სიმღერა, შენ მიერ არჩეულ დიზაინში." },
      { title: "დასაბეჭდი QR ბარათი", body: "დაბეჭდე ბარათი სახლში და გადაეცი ყვავილებთან ან საჩუქართან ერთად." },
      { title: "ერთჯერადი გადახდა", body: "გამოწერის გარეშე. მიმღებს აპლიკაცია არ სჭირდება." },
    ],
  },
  faq: {
    title: "კარგია იცოდე",
    items: [
      { q: "ვიხდი, სანამ ვნახავ?", a: "არა. ქმნი მილოცვას და ნახულობ ზუსტად ისე, როგორც მიმღები დაინახავს. გადახდა ბოლოს ხდება, გააქტიურებისას." },
      { q: "როგორ ხსნის მიმღები?", a: "ბმულით ან QR კოდის დასკანერებით. ის ტელეფონის ბრაუზერში იხსნება: ჯერ დალუქული კონვერტი, შემდეგ შენი სიტყვები." },
      { q: "ჩემი მილოცვა პირადია?", a: "დიახ. ყველა მილოცვას აქვს საკუთარი, გამოუცნობი მისამართი და საძიებო სისტემებში არასდროს ჩანს." },
    ],
  },
  closing: { title: "შენი სიტყვები. მისი წამი.", create: "შექმენი საჩუქარი" },
  demo: {
    close: "დემოს დახურვა",
    sampleNote: "ეს იყო სანიმუშო მილოცვა.",
    createOwn: "შექმენი შენი საჩუქარი",
    loading: "კონვერტი იხსნება…",
  },
  samples: {
    love: "ზოგჯერ უბრალოდ მინდა გავჩერდე და გითხრა: შენ საუკეთესო ხარ, რაც ჩემს ცხოვრებაში მომხდარა.",
    birthday: "გილოცავ დაბადების დღეს! დაე, ეს წელი იმდენ სინათლეს მოგიტანოს, რამდენსაც შენ ანიჭებ ყველას გარშემო.",
    anniversary: "კიდევ ერთი ჩვენი წელი. მადლობა ყოველი ჩვეულებრივი დღისთვის, რომელიც შენ გამო გახდა განსაკუთრებული.",
    newyear: "გილოცავ ახალ წელს! მადლობა ამ წლისთვის. დაე, მომავალი კიდევ უფრო თბილი იყოს.",
    thanks: "მადლობა ყველაფრისთვის, რაც გააკეთე, და იმისთვის, როგორც გააკეთე.",
    wedding: "გილოცავთ ქორწილს! გისურვებთ სიყვარულით, სიცილით და მშვიდი დილებით სავსე ერთად ცხოვრებას.",
  },
};

export const EMOTIONS_COPY: Record<Locale, EmotionsCopy> = { en, ka };

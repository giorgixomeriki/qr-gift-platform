import "server-only";
import type { Locale } from "@/lib/i18n/config";

/**
 * "Send someone a star" (direction B, design audit 2026-12-10) — the landing for the direct online gift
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
 * Local prototype only: a GEL price (minor units) to show when no database is
 * reachable. Ignored in production builds, which show the live row or nothing.
 */
export function prototypePriceMinor(): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const v = Number(process.env.EMOTIONS_PROTOTYPE_PRICE_MINOR);
  return Number.isInteger(v) && v > 0 ? v : null;
}

/** The gallery: every launch design with a rendered preview (public/site/designs), best first. */
export const GALLERY_THEMES = ["romantic", "luxury-vintage", "sakura-dream", "elegant", "wedding", "birthday", "celebration", "minimal"] as const;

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
  metaTitle: "Send someone a star · Personal digital greetings · QR STARR",
  metaDescription:
    "A personal digital greeting with your words, photos, voice and music. It arrives as a sealed letter and opens on their phone. Preview it free, pay once when you send it.",
  hero: {
    eyebrow: "QR STARR",
    title: "Send someone a star.",
    lead: "Your words, photos, voice and a song, sealed in a letter that opens on their phone, wherever they are.",
    create: "Create Your Star",
    demo: "Experience the Magic",
    priceLine: "{price} per greeting · paid once, after you preview it",
    priceUnavailable: "Paid once, after you preview it",
    cardCaption: "A real greeting, as it opens",
    featuresLabel: "What your greeting can hold",
    features: ["Personal message", "Photos and video", "Voice message", "Music", "Personal shareable link", "Printable QR gift card"],
    priceOnce: "{price} · one-time payment",
    badges: ["{count} designs", "Free preview", "Instant sharing"],
  },
  showcase: {
    label: "Try a real greeting",
    phone: "A real QR STARR greeting: {name}",
    designs: "Choose a design",
    open: "Open the greeting",
    fullscreen: "Full screen",
    createWith: "Create with this design",
    sample: "Sample",
    card: "Printable QR gift card",
    cardNote: "Comes with every greeting",
    cardTurn: "Turn the card over",
    cardFront: "Front of the printable QR gift card",
    cardBack: "Back of the printable QR gift card, with the greeting's QR code (sample)",
  },
  steps: {
    title: "Three steps, a few minutes",
    items: [
      { title: "Create", body: "Pick a design, write your words, add photos, a video, your voice or a song. Preview it exactly as they will see it." },
      { title: "Pay once", body: "Card payment through Bank of Georgia. Your greeting goes live only after the bank confirms the payment." },
      { title: "Send your star", body: "Share the private link, send the QR code, or print the card and hand it over." },
    ],
    alts: ["Choosing a design in QR STARR", "The one-time payment summary before paying", "The greeting is live, sealed in its envelope"],
  },
  gallery: {
    title: "Choose a world",
    lead: "Eight designs, each with its own typography, colour and opening. Tap one to watch it open.",
    all: "All",
    play: "Watch it open",
    custom: { badge: "Ninth design", cta: "Start designing" },
  },
  seasonCards: {
    christmas: { title: "Christmas", body: "A warm letter for the people you will miss at the table.", cta: "Christmas greetings" },
    newyear: { title: "New Year", body: "Thank them for this year. Wish them the next.", cta: "New Year greetings" },
  },
  occasions: {
    title: "What's the occasion?",
    lead: "Optional. Pick one and we'll suggest designs that fit, then play a real sample.",
    labels: { love: "Love", birthday: "Birthday", anniversary: "Anniversary", newyear: "New Year & Christmas", thanks: "Thank you", wedding: "Wedding" },
    preview: "Play sample",
    suggested: "Suggested designs",
  },
  pricing: {
    title: "One price, shown up front",
    perGreeting: "per greeting",
    included: ["Any design, with your letter, photos, video, voice and song", "A private link, a QR code and a printable card", "No subscription, no account, no app for them"],
    charged: "Charged in {currency}, exactly as shown. If your card is in another currency, your card issuer converts it and may add its own fee.",
    policies: "Delivery & refunds policy",
  },
  trust: {
    title: "Good to know before you pay",
    items: [
      { title: "Preview first", body: "Create and watch your greeting free. You pay only when you choose to send it." },
      { title: "Bank of Georgia payments", body: "Card details are entered on the bank's secure page, never on ours." },
      { title: "Private by design", body: "Every greeting has its own unguessable address and is never shown in search results." },
    ],
    operator: "Operated by {name}.",
    support: "Questions? Write to {email}.",
    contact: "Contact details",
  },
  seasonal: {
    title: "Christmas and New Year",
    lead: "For the people you will miss at the table this year, wherever they are.",
    christmas: "Christmas greetings",
    newyear: "New Year greetings",
  },
  partners: {
    title: "Florists and gift shops",
    body: "QR STARR also makes printed QR cards that turn a bouquet or a gift into a personal greeting.",
    link: "For partners",
  },
  faq: {
    title: "Questions",
    items: [
      { q: "Do I pay before I see it?", a: "No. You create the greeting and watch it exactly as the recipient will. Payment comes last, when you send it." },
      { q: "How does the recipient open it?", a: "With the link or by scanning the QR code. It opens in their phone's browser, no app needed: first a sealed envelope, then your words." },
      { q: "Is my greeting private?", a: "Yes. Every greeting has its own unguessable address and is never shown in search results." },
    ],
  },
  closing: { title: "Your words. Their star.", create: "Create Your Star" },
  demo: {
    close: "Close",
    sampleNote: "This was a sample greeting.",
    createOwn: "Create Your Star",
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

/** Georgian: reviewed for release 2026-12-10 (natural, second-person singular like the rest of the product). */
const ka: EmotionsCopy = {
  metaTitle: "აჩუქე ვარსკვლავი · პერსონალური ციფრული მილოცვები · QR STARR",
  metaDescription:
    "პერსონალური ციფრული მილოცვა შენი სიტყვებით, ფოტოებით, ხმითა და მუსიკით. დალუქული წერილივით იხსნება მის ტელეფონზე. ნახე უფასოდ, გადაიხადე ერთხელ — გაგზავნისას.",
  hero: {
    eyebrow: "QR STARR",
    title: "აჩუქე ვარსკვლავი.",
    lead: "შენი სიტყვები, ფოტოები, ხმა და სიმღერა — დალუქულ წერილში, რომელიც მის ტელეფონზე გაიხსნება, სადაც არ უნდა იყოს.",
    create: "შექმენი შენი ვარსკვლავი",
    demo: "იგრძენი მაგია",
    priceLine: "{price} · ერთჯერადი გადახდა, მხოლოდ ნახვის შემდეგ",
    priceUnavailable: "ერთჯერადი გადახდა, მხოლოდ ნახვის შემდეგ",
    cardCaption: "ნამდვილი მილოცვა — ზუსტად ისე, როგორც იხსნება",
    featuresLabel: "რას შეიძლება შეიცავდეს შენი მილოცვა",
    features: ["პირადი წერილი", "ფოტოები და ვიდეო", "ხმოვანი გზავნილი", "მუსიკა", "პირადი ბმული გასაზიარებლად", "ამოსაბეჭდი QR საჩუქრის ბარათი"],
    priceOnce: "{price} · ერთჯერადი გადახდა",
    badges: ["{count} დიზაინი", "უფასო პრევიუ", "მყისიერი გაზიარება"],
  },
  showcase: {
    label: "გამოსცადე ნამდვილი მილოცვა",
    phone: "ნამდვილი QR STARR მილოცვა: {name}",
    designs: "აირჩიე დიზაინი",
    open: "გახსენი მილოცვა",
    fullscreen: "სრულ ეკრანზე",
    createWith: "შექმენი ამ დიზაინით",
    sample: "ნიმუში",
    card: "ამოსაბეჭდი QR საჩუქრის ბარათი",
    cardNote: "მოყვება ყველა მილოცვას",
    cardTurn: "ბარათის შემობრუნება",
    cardFront: "ამოსაბეჭდი QR ბარათის წინა მხარე",
    cardBack: "ამოსაბეჭდი QR ბარათის უკანა მხარე მილოცვის QR კოდით (ნიმუში)",
  },
  steps: {
    title: "სამი ნაბიჯი, რამდენიმე წუთი",
    items: [
      { title: "შექმენი", body: "აირჩიე დიზაინი, დაწერე შენი სიტყვები, დაამატე ფოტოები, ვიდეო, ხმოვანი გზავნილი ან სიმღერა. ნახე ზუსტად ისე, როგორც მიმღები ნახავს." },
      { title: "ერთჯერადი გადახდა", body: "ბარათით გადაიხდი საქართველოს ბანკის დაცულ გვერდზე. მილოცვა აქტიურდება მხოლოდ მას შემდეგ, რაც ბანკი გადახდას დაადასტურებს." },
      { title: "გაუგზავნე ვარსკვლავი", body: "გაუზიარე პირადი ბმული, გაუგზავნე QR კოდი ან ამობეჭდე ბარათი და თავად გადაეცი." },
    ],
    alts: ["დიზაინის არჩევა QR STARR-ში", "ერთჯერადი გადახდის შეჯამება გადახდამდე", "მილოცვა აქტიურია, დალუქულია კონვერტში"],
  },
  gallery: {
    title: "აირჩიე სამყარო",
    lead: "რვა დიზაინი, თითოეული საკუთარი შრიფტით, ფერებითა და გახსნით. შეეხე და ნახე, როგორ იხსნება.",
    all: "ყველა",
    play: "ნახე გახსნა",
    custom: { badge: "მეცხრე დიზაინი", cta: "დაიწყე შექმნა" },
  },
  seasonCards: {
    christmas: { title: "შობა", body: "თბილი წერილი მათთვის, ვინც სადღესასწაულო სუფრასთან მოგენატრება.", cta: "საშობაო მილოცვები" },
    newyear: { title: "ახალი წელი", body: "მადლობა გასული წლისთვის, სურვილები — ახლისთვის.", cta: "საახალწლო მილოცვები" },
  },
  occasions: {
    title: "რა შემთხვევაა?",
    lead: "სურვილისამებრ: აირჩიე შემთხვევა და შემოგთავაზებთ შესაფერის დიზაინებს — ნამდვილ ნიმუშსაც ნახავ.",
    labels: { love: "სიყვარული", birthday: "დაბადების დღე", anniversary: "წლისთავი", newyear: "ახალი წელი და შობა", thanks: "მადლობა", wedding: "ქორწილი" },
    preview: "ნიმუშის ნახვა",
    suggested: "შემოთავაზებული დიზაინები",
  },
  pricing: {
    title: "ერთი ფასი, ყველაფერი წინასწარ ჩანს",
    perGreeting: "ერთი მილოცვა",
    included: ["ნებისმიერი დიზაინი შენი წერილით, ფოტოებით, ვიდეოთი, ხმითა და სიმღერით", "პირადი ბმული, QR კოდი და ამოსაბეჭდი ბარათი", "არც გამოწერა, არც რეგისტრაცია, არც აპლიკაცია მიმღებისთვის"],
    charged: "ჩამოგეჭრება ზუსტად ნაჩვენები თანხა, {currency}. თუ ბარათი სხვა ვალუტაშია, კონვერტაციას შენი ბანკი აკეთებს და შესაძლოა საკომისიოც დაამატოს.",
    policies: "მიწოდებისა და დაბრუნების წესები",
  },
  trust: {
    title: "სანამ გადაიხდი",
    items: [
      { title: "ჯერ ნახე", body: "შექმენი და ნახე მილოცვა უფასოდ. გადაიხდი მხოლოდ მაშინ, როცა გაგზავნას გადაწყვეტ." },
      { title: "გადახდა საქართველოს ბანკით", body: "ბარათის მონაცემებს ბანკის დაცულ გვერდზე შეიყვან და არა ჩვენს საიტზე." },
      { title: "მხოლოდ მისთვის", body: "ყოველ მილოცვას საკუთარი, გამოუცნობი მისამართი აქვს და საძიებო სისტემებში არ ჩანს." },
    ],
    operator: "მომსახურებას უწევს {name}.",
    support: "კითხვა გაქვს? მოგვწერე: {email}.",
    contact: "საკონტაქტო ინფორმაცია",
  },
  seasonal: {
    title: "შობა და ახალი წელი",
    lead: "მათთვის, ვინც წელს სადღესასწაულო სუფრასთან მოგენატრება, სადაც არ უნდა იყვნენ.",
    christmas: "საშობაო მილოცვები",
    newyear: "საახალწლო მილოცვები",
  },
  partners: {
    title: "ყვავილებისა და საჩუქრების მაღაზიებს",
    body: "QR STARR ასევე ამზადებს ნაბეჭდ QR ბარათებს, რომლებიც თაიგულს ან საჩუქარს პირად მილოცვად აქცევს.",
    link: "პარტნიორებს",
  },
  faq: {
    title: "კითხვები",
    items: [
      { q: "ნახვამდე უნდა გადავიხადო?", a: "არა. ჯერ ქმნი მილოცვას და ნახულობ ზუსტად ისე, როგორც მიმღები ნახავს. გადახდა ბოლო ნაბიჯია — გაგზავნისას." },
      { q: "როგორ გახსნის მიმღები?", a: "ბმულით ან QR კოდის დასკანერებით. მილოცვა ტელეფონის ბრაუზერში იხსნება, აპლიკაციის გარეშე: ჯერ დალუქული კონვერტი, შემდეგ შენი სიტყვები." },
      { q: "ჩემი მილოცვა პირადია?", a: "დიახ. ყოველ მილოცვას საკუთარი, გამოუცნობი მისამართი აქვს და საძიებო სისტემებში არ ჩანს." },
    ],
  },
  closing: { title: "შენი სიტყვები. მისი ვარსკვლავი.", create: "შექმენი შენი ვარსკვლავი" },
  demo: {
    close: "დახურვა",
    sampleNote: "ეს სანიმუშო მილოცვა იყო.",
    createOwn: "შექმენი შენი ვარსკვლავი",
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

/** Seasonal landing pages (SEO, prototype): hero + metadata on top of the same page. */
export type SeasonKey = "christmas" | "newyear";
export const SEASONAL_COPY: Record<SeasonKey, Record<Locale, { path: string; metaTitle: string; metaDescription: string; eyebrow: string; title: string; lead: string; faq: { q: string; a: string }[] }>> = {
  christmas: {
    en: {
      path: "/christmas-greetings",
      metaTitle: "Personal digital Christmas cards with photos, voice and music · QR STARR",
      metaDescription: "Send a personal digital Christmas greeting that opens like a sealed letter on their phone. Your words, photos, voice and a song. Preview free, pay once.",
      eyebrow: "Christmas greetings",
      title: "Send a Christmas star.",
      lead: "A Christmas greeting with your words, photos, voice and a carol, sealed in a letter that opens on their phone, however far away they are.",
      faq: [
        { q: "Can I send it to someone abroad?", a: "Yes. It is a link and a QR code: it opens in any phone browser, in any country, without an app." },
        { q: "How long does it take to make?", a: "A few minutes. Write your words, add what you like, preview it, and pay once when you send it." },
      ],
    },
    ka: {
      path: "/christmas-greetings",
      metaTitle: "პერსონალური ციფრული საშობაო ბარათები ფოტოთი, ხმითა და მუსიკით · QR STARR",
      metaDescription: "გაუგზავნე პერსონალური საშობაო მილოცვა, რომელიც დალუქული წერილივით იხსნება მის ტელეფონზე. შენი სიტყვები, ფოტოები, ხმა და სიმღერა.",
      eyebrow: "საშობაო მილოცვები",
      title: "აჩუქე საშობაო ვარსკვლავი.",
      lead: "საშობაო მილოცვა შენი სიტყვებით, ფოტოებით, ხმითა და საყვარელი სიმღერით — დალუქულ წერილში, რომელიც მის ტელეფონზე გაიხსნება, რაც არ უნდა შორს იყოს.",
      faq: [
        { q: "შემიძლია საზღვარგარეთ გავუგზავნო?", a: "დიახ. ეს არის ბმული და QR კოდი: იხსნება ნებისმიერი ტელეფონის ბრაუზერში, ნებისმიერ ქვეყანაში, აპლიკაციის გარეშე." },
        { q: "რამდენ ხანს სჭირდება შექმნა?", a: "რამდენიმე წუთს. დაწერე, დაამატე რაც გინდა, ნახე და გადაიხადე ერთხელ — გაგზავნისას." },
      ],
    },
  },
  newyear: {
    en: {
      path: "/new-year-greetings",
      metaTitle: "Personal digital New Year cards with photos, voice and music · QR STARR",
      metaDescription: "Start the year with a personal digital greeting that opens like a sealed letter on their phone. Your words, photos, voice and a song. Preview free, pay once.",
      eyebrow: "New Year greetings",
      title: "Send a star for the new year.",
      lead: "Thank them for this year and wish them the next, in your own words, photos, voice and music, sealed in a letter that opens on their phone.",
      faq: [
        { q: "Can I send it to someone abroad?", a: "Yes. It is a link and a QR code: it opens in any phone browser, in any country, without an app." },
        { q: "Can I send the same greeting to several people?", a: "Each greeting is made for one person and has its own private link. You can create as many as you like." },
      ],
    },
    ka: {
      path: "/new-year-greetings",
      metaTitle: "პერსონალური ციფრული საახალწლო ბარათები ფოტოთი, ხმითა და მუსიკით · QR STARR",
      metaDescription: "დაიწყე წელი პერსონალური ციფრული მილოცვით, რომელიც დალუქული წერილივით იხსნება მის ტელეფონზე. შენი სიტყვები, ფოტოები, ხმა და სიმღერა.",
      eyebrow: "საახალწლო მილოცვები",
      title: "აჩუქე ვარსკვლავი ახალ წელს.",
      lead: "მადლობა უთხარი გასული წლისთვის და მიულოცე ახალი — შენი სიტყვებით, ფოტოებით, ხმითა და მუსიკით, დალუქულ წერილში, რომელიც მის ტელეფონზე გაიხსნება.",
      faq: [
        { q: "შემიძლია საზღვარგარეთ გავუგზავნო?", a: "დიახ. ეს არის ბმული და QR კოდი: იხსნება ნებისმიერი ტელეფონის ბრაუზერში, ნებისმიერ ქვეყანაში, აპლიკაციის გარეშე." },
        { q: "შემიძლია ერთი მილოცვა რამდენიმე ადამიანს გავუგზავნო?", a: "ყოველი მილოცვა ერთი ადამიანისთვისაა და საკუთარი პირადი ბმული აქვს. შეგიძლია შექმნა იმდენი, რამდენიც გინდა." },
      ],
    },
  },
};

"""Builds final/*.md from live-2026-11-27/*.txt by applying the amendments below.

Run: python3 -I amend.py   (from this folder). Every old text must occur exactly once.
Amendment ids (A1...) match AMENDMENTS.md. Nothing here is deployed.
"""
import pathlib, difflib, sys

HERE = pathlib.Path(__file__).parent
LIVE, OUT = HERE / "live-2026-11-27", HERE / "final"

A = []  # (id, file, old, new)
def a(i, f, old, new): A.append((i, f, old, new))

# ---------- A1 online greeting (link) covered, not only partner cards ----------
a("A1", "terms.en", "These terms apply when you use qrapp.ge to create, activate or open a digital greeting on a QR Starr card.",
  "These terms apply when you use qrapp.ge to create, activate or open a digital greeting, either on a QR Starr card from a partner shop or as an online greeting delivered by link.")
a("A1", "terms.ka", "ეს პირობები მოქმედებს, როცა qrapp.ge-ს იყენებთ QR Starr-ის ბარათზე ციფრული მილოცვის შესაქმნელად, გასააქტიურებლად ან გასახსნელად.",
  "ეს პირობები მოქმედებს, როცა qrapp.ge-ს იყენებთ ციფრული მილოცვის შესაქმნელად, გასააქტიურებლად ან გასახსნელად — როგორც პარტნიორი მაღაზიის QR Starr-ის ბარათზე, ისე ბმულით მიწოდებული ონლაინ მილოცვის სახით.")
a("A1", "terms.en", "- A QR Starr card is a physical card with a QR code, which you receive from one of our partner shops.",
  "- A QR Starr card is a physical card with a QR code, which you receive from one of our partner shops.\n"
  "- An online greeting is created directly on qrapp.ge, without a physical card. After activation you receive a private link, its QR code and a printable card (PDF), which you can send or print yourself.\n"
  "- In these terms, “card” also means the private link and QR code of an online greeting.")
a("A1", "terms.ka", "- QR Starr-ის ბარათი არის ფიზიკური ბარათი QR კოდით, რომელსაც ჩვენი პარტნიორი მაღაზიისგან იღებთ.",
  "- QR Starr-ის ბარათი არის ფიზიკური ბარათი QR კოდით, რომელსაც ჩვენი პარტნიორი მაღაზიისგან იღებთ.\n"
  "- ონლაინ მილოცვა იქმნება პირდაპირ qrapp.ge-ზე, ფიზიკური ბარათის გარეშე. გააქტიურების შემდეგ იღებთ პირად ბმულს, მის QR კოდს და დასაბეჭდ ბარათს (PDF), რომელთა გაგზავნა ან დაბეჭდვა თავად შეგიძლიათ.\n"
  "- ამ პირობებში „ბარათი“ ონლაინ მილოცვის პირად ბმულსა და QR კოდსაც ნიშნავს.")
a("A1", "terms.en", "- Scan an unused QR Starr card and create your greeting.",
  "- Scan an unused QR Starr card, or start an online greeting on qrapp.ge, and create your greeting.")
a("A1", "terms.ka", "- დაასკანერეთ გამოუყენებელი QR Starr-ის ბარათი და შექმენით მილოცვა.",
  "- დაასკანერეთ გამოუყენებელი QR Starr-ის ბარათი ან დაიწყეთ ონლაინ მილოცვა qrapp.ge-ზე და შექმენით მილოცვა.")
a("A1", "delivery-and-refunds.en", "The activation fee makes your digital greeting available on one QR Starr card.",
  "The activation fee makes your digital greeting available on one QR Starr card, or, for an online greeting, through its private link and QR code.")
a("A1", "delivery-and-refunds.ka", "გააქტიურების საფასური თქვენს ციფრულ მილოცვას QR Starr-ის ერთ ბარათზე ხელმისაწვდომს ხდის.",
  "გააქტიურების საფასური თქვენს ციფრულ მილოცვას QR Starr-ის ერთ ბარათზე, ხოლო ონლაინ მილოცვის შემთხვევაში — მისი პირადი ბმულითა და QR კოდით ხელმისაწვდომს ხდის.")
a("A1", "delivery-and-refunds.en", "The only amount QR Starr charges is the activation fee for the greeting, shown before you pay. The partner shop sets its own terms for the card.",
  "The only amount QR Starr charges is the activation fee for the greeting, shown before you pay. The partner shop sets its own terms for the card.\n"
  "An online greeting has no physical card and nothing is posted: the private link, its QR code and a printable card (PDF) are available as soon as the greeting is activated.")
a("A1", "delivery-and-refunds.ka", "QR Starr-ის ერთადერთი საფასური მილოცვის გააქტიურების საფასურია, რომელიც გადახდამდე ჩანს. ბარათის მიწოდების პირობებს პარტნიორი მაღაზია ადგენს.",
  "QR Starr-ის ერთადერთი საფასური მილოცვის გააქტიურების საფასურია, რომელიც გადახდამდე ჩანს. ბარათის მიწოდების პირობებს პარტნიორი მაღაზია ადგენს.\n"
  "ონლაინ მილოცვას ფიზიკური ბარათი არ აქვს და არაფერი იგზავნება: პირადი ბმული, მისი QR კოდი და დასაბეჭდი ბარათი (PDF) ხელმისაწვდომია მილოცვის გააქტიურებისთანავე.")
a("A1", "privacy.en", "This policy explains what personal data QR Starr processes when you create, pay for or open a greeting, or use a partner account, and the rights you have.",
  "This policy explains what personal data QR Starr processes when you create, pay for or open a greeting (on a QR Starr card or as an online greeting delivered by link), or use a partner account, and the rights you have. In this policy, “card” also means the private link and QR code of an online greeting.")
a("A1", "privacy.ka", "როცა მილოცვას ქმნით, იხდით ან ხსნით, ან პარტნიორის ანგარიშით სარგებლობთ, და რა უფლებები გაქვთ.",
  "როცა მილოცვას ქმნით, იხდით ან ხსნით (QR Starr-ის ბარათზე ან ბმულით მიწოდებული ონლაინ მილოცვის სახით), ან პარტნიორის ანგარიშით სარგებლობთ, და რა უფლებები გაქვთ. ამ პოლიტიკაში „ბარათი“ ონლაინ მილოცვის პირად ბმულსა და QR კოდსაც ნიშნავს.")

# ---------- A3 consumer body named ----------
a("A3", "terms.en", "including your right to turn to the bodies responsible for consumer protection.",
  "including your right to apply to the Georgian Competition and Consumer Agency (LEPL), the body responsible for consumer protection in Georgia.")
a("A3", "terms.ka", "მათ შორის მომხმარებელთა უფლებების დაცვაზე პასუხისმგებელი ორგანოებისთვის მიმართვის უფლებას.",
  "მათ შორის საქართველოს კონკურენციისა და მომხმარებლის სააგენტოსთვის (სსიპ) — მომხმარებელთა უფლებების დაცვაზე პასუხისმგებელი ორგანოსთვის — მიმართვის უფლებას.")

# ---------- A4 international customers ----------
a("A4", "terms.en", "These terms are governed by the law of Georgia. If something goes wrong,",
  "These terms are governed by the law of Georgia. If you live outside Georgia, this choice of law does not deprive you of the protection of mandatory consumer law of your country of residence, where that law applies to you. "
  "Prices are in Georgian lari (GEL); if your card is in another currency, your card issuer converts the amount and may charge its own fee, and QR Starr charges no conversion fee. "
  "If something goes wrong,")
a("A4", "terms.ka", "ამ პირობებზე ვრცელდება საქართველოს კანონმდებლობა. თუ რამე არასწორად მოხდა,",
  "ამ პირობებზე ვრცელდება საქართველოს კანონმდებლობა. თუ საქართველოს ფარგლებს გარეთ ცხოვრობთ, სამართლის ეს არჩევანი არ გართმევთ თქვენი საცხოვრებელი ქვეყნის მომხმარებელთა დაცვის იმპერატიული ნორმებით მინიჭებულ დაცვას, თუ ეს ნორმები თქვენზე ვრცელდება. "
  "ფასები მითითებულია ქართულ ლარში (GEL); თუ თქვენი ბარათი სხვა ვალუტაშია, თანხას აკონვერტირებს ბარათის გამცემი ბანკი, რომელმაც შეიძლება ამისთვის საკუთარი საფასური დააკისროს, ხოლო QR Starr კონვერტაციისთვის დამატებით თანხას არ იღებს. "
  "თუ რამე არასწორად მოხდა,")
a("A4", "privacy.en", "Where processing is based on your consent, you can withdraw it at any time. You can also lodge a complaint with the State Audit Office of Georgia.",
  "Where processing is based on your consent, you can withdraw it at any time. You can also lodge a complaint with the State Audit Office of Georgia. If you live in another country, you may also have the right to complain to the data protection authority of that country.")
a("A4", "privacy.ka", "თუ დამუშავება თქვენს თანხმობას ეფუძნება, მისი გამოხმობა ნებისმიერ დროს შეგიძლიათ. ასევე შეგიძლიათ საჩივრით მიმართოთ საქართველოს სახელმწიფო აუდიტის სამსახურს.",
  "თუ დამუშავება თქვენს თანხმობას ეფუძნება, მისი გამოხმობა ნებისმიერ დროს შეგიძლიათ. ასევე შეგიძლიათ საჩივრით მიმართოთ საქართველოს სახელმწიფო აუდიტის სამსახურს. თუ სხვა ქვეყანაში ცხოვრობთ, შესაძლოა გქონდეთ ამ ქვეყნის პერსონალურ მონაცემთა დაცვის ორგანოსთვის საჩივრით მიმართვის უფლებაც.")

# ---------- A5 data request deadlines stated (PDP Law Art. 13-17) ----------
a("A5", "privacy.en", "We answer within the time limits set by the Law of Georgia on Personal Data Protection and tell you if we need more time where the law allows it.",
  "We answer within 10 working days (a request to restrict (block) processing: within 3 working days), as the Law of Georgia on Personal Data Protection requires. In special cases the law allows up to 10 more working days; if we need them, we tell you why. Requests are free of charge.")
a("A5", "privacy.ka", "გიპასუხებთ „პერსონალურ მონაცემთა დაცვის შესახებ“ საქართველოს კანონით დადგენილ ვადებში, ხოლო თუ კანონი დამატებით დროს დაუშვებს და ის დაგვჭირდება, ამის შესახებ გაცნობებთ.",
  "გიპასუხებთ 10 სამუშაო დღის განმავლობაში (დამუშავების შეზღუდვის (დაბლოკვის) მოთხოვნაზე — 3 სამუშაო დღის განმავლობაში), როგორც ამას „პერსონალურ მონაცემთა დაცვის შესახებ“ საქართველოს კანონი მოითხოვს. განსაკუთრებულ შემთხვევებში კანონი დამატებით არაუმეტეს 10 სამუშაო დღეს უშვებს; თუ ის დაგვჭირდება, მიზეზს გაცნობებთ. მოთხოვნა უფასოა.")

# A6 (total price "including any taxes") DEFERRED: no tax-inclusive claim until the VAT status is confirmed (Q8).

# ---------- A2 withdrawal clause names both channels (matches the checkout consent) ----------
a("A2", "terms.en", "by activating the greeting on the card, and you acknowledge", "by activating the greeting (on the card or as an online greeting link), and you acknowledge")
a("A2", "terms.ka", "— მილოცვის ბარათზე გააქტიურებით —", "— მილოცვის გააქტიურებით (ბარათზე ან ონლაინ მილოცვის ბმულზე) —")
a("A2", "delivery-and-refunds.en", "by activating the greeting, and acknowledge", "by activating the greeting (on the card or as an online greeting link), and acknowledge")
a("A2", "delivery-and-refunds.ka", "— მილოცვის გააქტიურებით —", "— მილოცვის გააქტიურებით (ბარათზე ან ონლაინ მილოცვის ბმულზე) —")

TITLE = {"terms": ("Terms and conditions", "წესები და პირობები"), "privacy": ("Privacy policy", "კონფიდენციალურობის პოლიტიკა"),
         "delivery-and-refunds": ("Delivery, cancellation and refunds", "მიწოდება, გაუქმება და თანხის დაბრუნება")}
HEAD = {"en": "> **FINAL DRAFT, NOT IN FORCE.** Proposed version of 4 December 2026 for owner approval and professional legal review. Based on the live text in force since 27 November 2026 (production f8054a2) plus amendments {ids}. Proposed effective date: see OWNER_APPROVAL_CHECKLIST_KA.md. Not legal advice; not approved by a lawyer.\n",
        "ka": "> **საბოლოო პროექტი, ძალაში არ არის.** 2026 წლის 4 დეკემბრის შემოთავაზებული ვერსია მფლობელის დასამტკიცებლად და იურისტის განსახილველად. საფუძველია 2026 წლის 27 ნოემბრიდან მოქმედი ტექსტი (პროდაქშენი f8054a2) და ცვლილებები {ids}. შემოთავაზებული ძალაში შესვლის თარიღი: იხ. OWNER_APPROVAL_CHECKLIST_KA.md. არ არის იურიდიული კონსულტაცია; იურისტის მიერ დამტკიცებული არ არის.\n"}

OUT.mkdir(exist_ok=True)
diff_all, ok = [], True
for doc in TITLE:
    for lang in ("ka", "en"):
        key = f"{doc}.{lang}"
        text = (LIVE / f"{key}.txt").read_text()
        ids = []
        for i, f, old, new in A:
            if f != key: continue
            n = text.count(old)
            if n != 1: print(f"FAIL {i} {key}: found {n}x: {old[:60]}"); ok = False; continue
            text = text.replace(old, new); ids.append(i)
        ids = sorted(set(ids)) or ["—"]
        body = HEAD[lang].format(ids=", ".join(ids)) + "\n" + text
        (OUT / f"{key}.md").write_text(body)
        diff_all += difflib.unified_diff((LIVE / f"{key}.txt").read_text().splitlines(True), text.splitlines(True), f"live/{key}", f"final/{key}", n=0)
(HERE / "final" / "CHANGES.diff").write_text("".join(diff_all))
print("OK" if ok else "ERRORS", len(A), "amendments")
sys.exit(0 if ok else 1)

# -*- coding: utf-8 -*-
"""Final corrections of 2026-12-04 (owner brief: partial refunds, card/link consistency, music, availability).

  python3 -I docs/legal/release-2026-12/corrections_2026-12-04.py <repo>

Strict: every anchor must occur exactly once, otherwise nothing is written. Applied once on top of 831c3f6.
Terms / Delivery-and-refunds edits take effect for new orders at T0. Privacy edits here (music, cookies,
providers) correct the description of processing that already happens in production (Spotify/YouTube
players and metadata are enabled), so they are proposed for T0 too (decision D6); the announced privacy
changes (A1/A4/A5) stay in privacy_steps.py for T14.
"""
import json, sys

root = sys.argv[1]
I = "\n              "

E = {
    "en": [
        # --- C1 partial refunds: one rule everywhere (refunds are always of the full fee; code supports only that)
        ("Whether any part of the activation fee is returned when a greeting is blocked is decided in the same way.",
         "Whether the activation fee is refunded when a greeting is blocked is decided in the same way; a refund is always of the full fee."),
        ("and decide whether any part of the activation fee is returned in line with the law.",
         "and decide, in line with the law, whether the activation fee is refunded. A refund is always of the full fee (see “How refunds are paid”)."),
        # --- C2 card / link / bank card
        ("\"In these terms, “card” also means the private link and QR code of an online greeting.\",",
         "\"In these terms, “card” also means the private link and QR code of an online greeting. The card you pay with is called your “bank card”.\","),
        ("By scanning an unused card you can create a **digital greeting**",
         "By scanning an unused card, or by starting an online greeting on qrapp.ge, you can create a **digital greeting**"),
        ("The recipient opens it by scanning the same card,", "The recipient opens it by scanning the same card or opening its link,"),
        ("**Access** is when the recipient can open the greeting by scanning the card:", "**Access** is when the recipient can open the greeting by scanning the card or opening its link:"),
        ("Card details are entered only on", "Bank card details are entered only on"),
        ("\"lead\": \"How your greeting is delivered, what happens if you change your mind, and when you get your money back.\"",
         "\"lead\": \"How your greeting is delivered, what happens if you change your mind, and when you get your money back. In this policy, “card” means the QR Starr card or, for an online greeting, its private link and QR code; the card you pay with is called your “bank card”.\""),
        ("From then on, scanning the card opens it;", "From then on, scanning the card or opening its link opens it;"),
        ("Scanning the card opens the greeting, or shows the waiting screen", "Scanning the card or opening its link opens the greeting, or shows the waiting screen"),
        ("You receive a **full refund** of the activation fee, to the card you paid with, if:", "You receive a **full refund** of the activation fee, to the bank card you paid with, if:"),
        ("Refunds are paid back to the card you paid with,", "Refunds are paid back to the bank card you paid with,"),
        # --- C3 availability: the 360-day limit counts from when the opening time is set
        ("an opening time can be set at most 360 days ahead.", "an opening time can be set at most 360 days ahead of the moment you set it."),
        # --- C5 music (Terms)
        ("The song stays on that service and opens there; QR Starr does not play, copy or sell it.",
         "The song stays on that service: it opens there or, where available, plays in that service’s official player inside the greeting after a tap. QR Starr does not host, copy or sell it."),
        ("The song stays on that service and opens there, under that service's own terms. We don't play, copy or sell it,",
         "The song stays on that service, under that service's own terms: it opens there or, where available, plays in that service's official embedded player inside the greeting once the viewer taps it, streamed by that service. We don't host, copy or sell it,"),
        ("to show the video's title, channel and thumbnail. By adding",
         "to show the video's title, channel and thumbnail. For Spotify links we use Spotify's public oEmbed service to show the song's title and cover. By adding"),
        # --- C5 music (Privacy: describes processing that already happens)
        ("Opening the link takes you to YouTube. Google's use",
         "Opening the link takes you to YouTube. Where the official player is offered and the viewer taps play, YouTube's player is loaded from youtube.com in the viewer's browser; YouTube then receives the same information and may set its own cookies. Google's use"),
        ("Spotify links are plain links. We send Spotify nothing; Spotify receives information about you only if you open the link.",
         "For Spotify links, our server sends Spotify only the link's identifier, through Spotify's public oEmbed service, to get the song's title and cover image, and keeps them for at most one hour. The cover is then loaded in the viewer's browser directly from Spotify's servers, so Spotify receives that browser's IP address and standard request information. Where the official player is offered and the viewer taps play, Spotify's player is loaded from open.spotify.com and Spotify may set its own cookies. Opening the link takes you to Spotify. Spotify's use of this data is governed by the [Spotify Privacy Policy](https://www.spotify.com/legal/privacy-policy/)."),
        ("[\"Google (YouTube)\", \"Title, channel and thumbnail of YouTube links in a greeting (YouTube API Services), as an independent controller under the Google Privacy Policy\"],",
         "[\"Google (YouTube)\", \"Title, channel and thumbnail of YouTube links in a greeting (YouTube API Services) and, if the viewer taps play, its official player, as an independent controller under the Google Privacy Policy\"],"
         + I + "[\"Spotify\", \"Title and cover of Spotify links in a greeting and, if the viewer taps play, its official player, as an independent controller under its own privacy policy\"],"),
        ("We use only what the service needs to work. We don’t use advertising or analytics cookies.",
         "We use only what the service needs to work. We don’t use advertising or analytics cookies. If a viewer taps play on a song, the music service’s official player (YouTube or Spotify) loads from that service and may set its own cookies under its own policy; we neither set nor read them."),
    ],
    "ka": [
        ("ასევე ინდივიდუალურად წყდება, ბრუნდება თუ არა გააქტიურების საფასური ან მისი ნაწილი, როცა მილოცვა იბლოკება.",
         "ასევე ინდივიდუალურად წყდება, ბრუნდება თუ არა გააქტიურების საფასური, როცა მილოცვა იბლოკება; თანხა ყოველთვის სრულად ბრუნდება."),
        ("და კანონის შესაბამისად ვწყვეტთ, ბრუნდება თუ არა გააქტიურების საფასური ან მისი ნაწილი.",
         "და კანონის შესაბამისად ვწყვეტთ, ბრუნდება თუ არა გააქტიურების საფასური. თანხა ყოველთვის სრულად ბრუნდება (იხ. „როგორ ბრუნდება თანხა“)."),
        ("\"ამ პირობებში „ბარათი“ ონლაინ მილოცვის პირად ბმულსა და QR კოდსაც ნიშნავს.\",",
         "\"ამ პირობებში „ბარათი“ ონლაინ მილოცვის პირად ბმულსა და QR კოდსაც ნიშნავს. ბარათს, რომლითაც იხდით, „საბანკო ბარათს“ ვუწოდებთ.\","),
        ("გამოუყენებელი ბარათის დასკანერებით შეგიძლიათ შექმნათ **ციფრული მილოცვა**",
         "გამოუყენებელი ბარათის დასკანერებით ან qrapp.ge-ზე ონლაინ მილოცვის დაწყებით შეგიძლიათ შექმნათ **ციფრული მილოცვა**"),
        ("ადრესატი მას იმავე ბარათის დასკანერებით ხსნის", "ადრესატი მას იმავე ბარათის დასკანერებით ან მისი ბმულის გახსნით ხსნის"),
        ("**წვდომა** არის მომენტი, როცა ადრესატს შეუძლია მილოცვის გახსნა ბარათის დასკანერებით:",
         "**წვდომა** არის მომენტი, როცა ადრესატს შეუძლია მილოცვის გახსნა ბარათის დასკანერებით ან მისი ბმულის გახსნით:"),
        ("ბარათის მონაცემები შეგყავთ მხოლოდ", "საბანკო ბარათის მონაცემები შეგყავთ მხოლოდ"),
        ("\"lead\": \"როგორ მიიწოდება თქვენი მილოცვა, რა ხდება, თუ გადაიფიქრებთ, და როდის გიბრუნდებათ თანხა.\"",
         "\"lead\": \"როგორ მიიწოდება თქვენი მილოცვა, რა ხდება, თუ გადაიფიქრებთ, და როდის გიბრუნდებათ თანხა. ამ პოლიტიკაში „ბარათი“ ნიშნავს QR Starr-ის ბარათს, ხოლო ონლაინ მილოცვის შემთხვევაში — მის პირად ბმულსა და QR კოდს; ბარათს, რომლითაც იხდით, „საბანკო ბარათს“ ვუწოდებთ.\""),
        ("ამის შემდეგ ბარათის დასკანერება მას ხსნის;", "ამის შემდეგ ბარათის დასკანერება ან მისი ბმულის გახსნა მას ხსნის;"),
        ("ბარათის დასკანერება მილოცვას ხსნის, ან თქვენ მიერ არჩეულ გახსნის დრომდე", "ბარათის დასკანერება ან მისი ბმულის გახსნა მილოცვას ხსნის, ან თქვენ მიერ არჩეულ გახსნის დრომდე"),
        ("გააქტიურების საფასური **სრულად** გიბრუნდებათ იმ ბარათზე, რომლითაც გადაიხადეთ, თუ:", "გააქტიურების საფასური **სრულად** გიბრუნდებათ იმ საბანკო ბარათზე, რომლითაც გადაიხადეთ, თუ:"),
        ("თანხა ბრუნდება იმ ბარათზე, რომლითაც გადაიხადეთ,", "თანხა ბრუნდება იმ საბანკო ბარათზე, რომლითაც გადაიხადეთ,"),
        ("გახსნის დროის დაყენება შესაძლებელია მაქსიმუმ 360 დღით წინ.", "გახსნის დროის დაყენება შესაძლებელია მაქსიმუმ 360 დღით წინ, მისი დაყენების მომენტიდან."),
        ("სიმღერა იმავე სერვისზე რჩება და იქ იხსნება; QR Starr მას არ უკრავს, არ აკოპირებს და არ ყიდის.",
         "სიმღერა იმავე სერვისზე რჩება: ის იქ იხსნება ან, სადაც ეს შესაძლებელია, ამ სერვისის ოფიციალურ პლეერში უკრავს მილოცვის შიგნით, შეხების შემდეგ. QR Starr მას არ ინახავს, არ აკოპირებს და არ ყიდის."),
        ("სიმღერა იმავე სერვისზე რჩება და იქ იხსნება, ამ სერვისის საკუთარი პირობებით. ჩვენ მას არ ვუკრავთ, არ ვაკოპირებთ და არ ვყიდით",
         "სიმღერა იმავე სერვისზე რჩება, ამ სერვისის საკუთარი პირობებით: ის იქ იხსნება ან, სადაც ეს შესაძლებელია, ამ სერვისის ოფიციალურ ჩაშენებულ პლეერში უკრავს მილოცვის შიგნით, მას შემდეგ, რაც მნახველი მას შეეხება; მუსიკას თავად ეს სერვისი გადასცემს. ჩვენ მას არ ვინახავთ, არ ვაკოპირებთ და არ ვყიდით"),
        ("რათა ვაჩვენოთ ვიდეოს სათაური, არხი და მინიატურა. მილოცვაში",
         "რათა ვაჩვენოთ ვიდეოს სათაური, არხი და მინიატურა. Spotify-ის ბმულებისთვის ვიყენებთ Spotify-ის საჯარო oEmbed სერვისს, რათა ვაჩვენოთ სიმღერის სათაური და ყდა. მილოცვაში"),
        ("ბმულის გახსნა YouTube-ზე გადაგიყვანთ. ამ მონაცემების Google-ის",
         "ბმულის გახსნა YouTube-ზე გადაგიყვანთ. თუ ოფიციალური პლეერი ხელმისაწვდომია და მნახველი დაკვრას დააჭერს, YouTube-ის პლეერი youtube.com-იდან იტვირთება მნახველის ბრაუზერში; YouTube ამ დროსაც იღებს იმავე ინფორმაციას და შეიძლება საკუთარი ქუქი-ფაილები დააყენოს. ამ მონაცემების Google-ის"),
        ("Spotify-ის ბმულები ჩვეულებრივი ბმულებია. Spotify-ს არაფერს ვუგზავნით; Spotify თქვენ შესახებ ინფორმაციას მხოლოდ მაშინ იღებს, თუ ბმულს გახსნით.",
         "Spotify-ის ბმულებისთვის ჩვენი სერვერი Spotify-ს, მისი საჯარო oEmbed სერვისის მეშვეობით, უგზავნის მხოლოდ ბმულის იდენტიფიკატორს, რათა მიიღოს სიმღერის სათაური და ყდის სურათი, და მათ მაქსიმუმ ერთი საათით ინახავს. ყდა მნახველის ბრაუზერში პირდაპირ Spotify-ის სერვერებიდან იტვირთება, ამიტომ Spotify იღებს ამ ბრაუზერის IP მისამართს და მოთხოვნის სტანდარტულ ინფორმაციას. თუ ოფიციალური პლეერი ხელმისაწვდომია და მნახველი დაკვრას დააჭერს, Spotify-ის პლეერი open.spotify.com-იდან იტვირთება და Spotify-მ შეიძლება საკუთარი ქუქი-ფაილები დააყენოს. ბმულის გახსნა Spotify-ზე გადაგიყვანთ. ამ მონაცემების Spotify-ის მიერ გამოყენებას არეგულირებს [Spotify-ის კონფიდენციალურობის პოლიტიკა](https://www.spotify.com/legal/privacy-policy/)."),
        ("[\"Google (YouTube)\", \"მილოცვაში არსებული YouTube-ის ბმულების სათაური, არხი და მინიატურა (YouTube API Services), როგორც დამოუკიდებელი პასუხისმგებელი პირი, Google-ის კონფიდენციალურობის პოლიტიკით\"],",
         "[\"Google (YouTube)\", \"მილოცვაში არსებული YouTube-ის ბმულების სათაური, არხი და მინიატურა (YouTube API Services) და, თუ მნახველი დაკვრას დააჭერს, მისი ოფიციალური პლეერი, როგორც დამოუკიდებელი პასუხისმგებელი პირი, Google-ის კონფიდენციალურობის პოლიტიკით\"],"
         + I + "[\"Spotify\", \"მილოცვაში არსებული Spotify-ის ბმულების სათაური და ყდა და, თუ მნახველი დაკვრას დააჭერს, მისი ოფიციალური პლეერი, როგორც დამოუკიდებელი პასუხისმგებელი პირი, საკუთარი კონფიდენციალურობის პოლიტიკით\"],"),
        ("ვიყენებთ მხოლოდ იმას, რაც მომსახურების მუშაობისთვის აუცილებელია. სარეკლამო ან ანალიტიკურ ქუქი-ფაილებს არ ვიყენებთ.",
         "ვიყენებთ მხოლოდ იმას, რაც მომსახურების მუშაობისთვის აუცილებელია. სარეკლამო ან ანალიტიკურ ქუქი-ფაილებს არ ვიყენებთ. თუ მნახველი სიმღერის დაკვრას დააჭერს, მუსიკალური სერვისის (YouTube-ის ან Spotify-ის) ოფიციალური პლეერი ამ სერვისიდან იტვირთება და შეიძლება საკუთარი ქუქი-ფაილები დააყენოს მისივე წესებით; ჩვენ მათ არ ვაყენებთ და არ ვკითხულობთ."),
    ],
}

out = {}
for l, edits in E.items():
    p = f"{root}/src/messages/site/{l}.json"
    s = open(p, encoding="utf-8").read()
    for old, new in edits:
        n = s.count(old)
        assert n == 1, (l, n, old[:80])
        s = s.replace(old, new)
    json.loads(s)
    out[p] = s
for p, s in out.items():
    open(p, "w", encoding="utf-8").write(s)
print("applied", sum(len(v) for v in E.values()))

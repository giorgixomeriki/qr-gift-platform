# -*- coding: utf-8 -*-
"""Privacy policy changes for private sender access (DRAFT until the owner approves the wording).

  python3 -I docs/sender-access/privacy_sender_steps.py <repo> announce <EFFECTIVE> <NOTICE>
      Adds a second "Planned changes" notice. NOTICE = the day it goes live, EFFECTIVE >= NOTICE + 15 days
      (14 full days, as the policy promises). The 19 December notice, its date and its env values stay as they are.
  python3 -I docs/sender-access/privacy_sender_steps.py <repo> pointer
      Run straight after privacy_steps.py step2 (19 December): step2 removes the pointer in the introduction,
      which must stay while this second notice is up.
  python3 -I docs/sender-access/privacy_sender_steps.py <repo> apply <EFFECTIVE>
      On EFFECTIVE: puts the changes in force and removes the notice. Deploy with LEGAL_EFFECTIVE_DATE_PRIVACY=<EFFECTIVE>.

Every edit must match exactly once, otherwise nothing is written. Terms, refunds and checkout consent are untouched.
"""
import json, sys
from datetime import date, timedelta

# (where, text in force now, text after the change). None = a new table row, placed after the row named in ANCHORS.
EDITS = {
    "en": [
        ("What we collect: sender", None, ["Sender", "Your private sender link (we keep only a hash, from which the link can’t be read) and when it was created or turned off", "Opening your private sender page on any device, and letting you replace the link or turn it off"]),
        ("What we collect: sender", None, ["Sender, only if you choose to", "Your email address, its confirmation, your notification setting, and the time and wording of your consent", "Emailing you a confirmation code, your private link and short notifications about your greeting"]),
        ("What we collect: recipient", ["Recipient (opens the card)", "When the greeting is opened, recorded against the card, not against you as a person", "Confirming delivery, evidence in payment disputes, usage statistics"],
         ["Recipient (opens the card)", "When the greeting is opened, recorded against the card, not against you as a person", "Confirming delivery, showing the sender that the greeting was opened and when it was first opened, evidence in payment disputes, usage statistics"]),
        ("What we collect: recipient", None, ["Recipient, only if you choose to", "The reaction you pick, your short reply (up to 280 characters) and when you sent them", "Showing them to the sender of the greeting"]),
        ("Legal bases: contract", "creating, storing and showing the greeting, the edit key, payment,", "creating, storing and showing the greeting, the edit key, the private sender link and page, payment,"),
        ("Legal bases: legitimate interest", "technical logs, the time a greeting is opened, usage statistics and evidence in payment disputes.", "technical logs, the time a greeting is opened and showing it to the sender, passing a recipient’s reaction and reply to the sender, usage statistics and evidence in payment disputes;"),
        ("Legal bases: consent", None, "**Consent:** the sender’s email address and the emails sent to it. Giving an address is optional, and everything else works without it."),
        ("Your content", "Partner shops can’t see greeting content; they only see whether a card has been used.", "Partner shops can’t see greeting content, reactions, replies or private sender links; they only see whether a card has been used."),
        ("QR links and sharing", None, "The sender also has a separate private link. Whoever holds it can see whether and when the greeting was first opened, the reaction and the reply, and can manage the sender’s page. Keep it to yourself and don’t send it to the recipient. The sender can replace it or turn it off on that page at any time; earlier links then stop working on every device. The recipient’s link and the QR code never give access to the sender’s page."),
        ("QR links and sharing", None, "If you send a reaction or a reply as a recipient, only the sender of the greeting sees it. It doesn’t appear to anyone else who opens the greeting. Sending one is optional. You can ask us to delete it at any time."),
        ("Providers: Resend", "Email delivery to partners and administrators only (sign-in and invitation links)", "Email delivery to partners and administrators (sign-in and invitation links) and to senders who asked for it (confirmation code, private link and notifications)"),
        ("Emails", "We do not send emails to senders or recipients.", "We email a sender only if they enter their address on their private page and agree to it. These emails never contain the greeting, the reaction or the text of the reply. We do not send emails to recipients."),
        ("Transfer to the United States", "Email sent through Resend goes only to partners and administrators and is processed in the United States, which is not on that list. We send it only with the written consent of each partner and administrator, given after we have told them about the risks of this transfer.",
         "Email sent through Resend goes only to partners, administrators and senders who asked for it, and is processed in the United States, which is not on that list. We send it only with the written consent of each of them, given after we have told them about the risks of this transfer; a sender gives it electronically on their private page, before the first email, and we record its time and wording."),
        ("Cookies: edit key", ["qr_edit_…", "Your private access to edit a greeting before paying; afterwards, it lets you see the “sent by you” note", "{{fact.editAccessDays}} days"],
         ["qr_edit_…", "Your private access to edit a greeting before paying; afterwards, it lets this browser show you the “sent by you” note, the reaction and reply, and your private sender page", "{{fact.editAccessDays}} days before activation; up to 1 year from your last visit after activation"]),
        ("Cookies: private sender page", None, ["qr_sender_…", "Opens your private sender page on a device where you used your private link; works only while that link is valid", "1 year"]),
        ("Cookies: private sender page", None, ["qr_online_gifts", "Remembers the online greetings started in this browser, so you can find them again", "180 days"]),
        ("Cookies: private sender page", None, ["qr_currency", "Remembers the currency you chose", "1 year"]),
        ("Cookies: private sender page", None, ["qr_cur_tz", "A country code your browser works out from its own time zone setting, to suggest a currency", "30 days"]),
        ("Retention", None, "Reactions, replies, the time of first opening and private sender links (as a hash) are kept as long as the greeting itself. A replaced or turned-off link is deleted straight away."),
        ("Retention", None, "A sender’s email address is kept until the sender removes it on their private page or asks us to delete it. Turning off notifications or the private link stops the notifications but doesn’t delete a confirmed address; “Remove my email” does. An address that was never confirmed gets no notifications and is deleted when the link is turned off or at your request."),
        ("Withdrawing consent", "Where processing is based on your consent, you can withdraw it at any time.", "Where processing is based on your consent, you can withdraw it at any time. A sender can withdraw consent to emails by removing the address on their private page."),
    ],
    "ka": [
        ("რა მონაცემებს ვაგროვებთ: გამგზავნი", None, ["გამგზავნი", "გამგზავნის პირადი ბმული (ვინახავთ მხოლოდ ჰეშს, რომლიდანაც ბმულის აღდგენა შეუძლებელია) და მისი შექმნის ან გათიშვის დრო", "რომ პირადი გვერდი ნებისმიერი მოწყობილობიდან გახსნათ და ბმული შეცვალოთ ან გათიშოთ"]),
        ("რა მონაცემებს ვაგროვებთ: გამგზავნი", None, ["გამგზავნი, მხოლოდ თქვენი სურვილით", "თქვენი ელფოსტის მისამართი, მისი დადასტურება, შეტყობინებების პარამეტრი და თქვენი თანხმობის დრო და ტექსტი", "დადასტურების კოდის, პირადი ბმულისა და მილოცვის შესახებ მოკლე შეტყობინებების ელფოსტით გამოგზავნა"]),
        ("რა მონაცემებს ვაგროვებთ: ადრესატი", ["ადრესატი (ხსნის ბარათს)", "მილოცვის გახსნის დრო, რომელიც ბარათთან არის დაკავშირებული და არა თქვენს პიროვნებასთან", "მიწოდების დადასტურება, მტკიცებულება გადახდის დავისას, გამოყენების სტატისტიკა"],
         ["ადრესატი (ხსნის ბარათს)", "მილოცვის გახსნის დრო, რომელიც ბარათთან არის დაკავშირებული და არა თქვენს პიროვნებასთან", "მიწოდების დადასტურება, გამგზავნისთვის ჩვენება, რომ მილოცვა გაიხსნა და როდის გაიხსნა პირველად, მტკიცებულება გადახდის დავისას, გამოყენების სტატისტიკა"]),
        ("რა მონაცემებს ვაგროვებთ: ადრესატი", None, ["ადრესატი, მხოლოდ თქვენი სურვილით", "თქვენ მიერ არჩეული რეაქცია, მოკლე პასუხი (არაუმეტეს 280 სიმბოლო) და მათი გაგზავნის დრო", "მილოცვის გამგზავნისთვის ჩვენება"]),
        ("სამართლებრივი საფუძვლები: ხელშეკრულება", "მილოცვის შექმნა, შენახვა და ჩვენება, რედაქტირების გასაღები, გადახდა,", "მილოცვის შექმნა, შენახვა და ჩვენება, რედაქტირების გასაღები, გამგზავნის პირადი ბმული და გვერდი, გადახდა,"),
        ("სამართლებრივი საფუძვლები: ლეგიტიმური ინტერესი", "ტექნიკური ჟურნალები, მილოცვის გახსნის დრო, გამოყენების სტატისტიკა და მტკიცებულება გადახდის დავისას.", "ტექნიკური ჟურნალები, მილოცვის გახსნის დრო და მისი ჩვენება გამგზავნისთვის, ადრესატის რეაქციისა და პასუხის გადაცემა გამგზავნისთვის, გამოყენების სტატისტიკა და მტკიცებულება გადახდის დავისას;"),
        ("სამართლებრივი საფუძვლები: თანხმობა", None, "**თანხმობა:** გამგზავნის ელფოსტის მისამართი და მასზე გაგზავნილი წერილები. მისამართის მითითება ნებაყოფლობითია და მის გარეშეც ყველაფერი დანარჩენი მუშაობს."),
        ("თქვენი შინაარსი", "პარტნიორ მაღაზიებს მილოცვის შინაარსის ნახვა არ შეუძლიათ; ისინი მხოლოდ ხედავენ, გამოყენებულია თუ არა ბარათი.", "პარტნიორ მაღაზიებს მილოცვის შინაარსის, რეაქციების, პასუხებისა და გამგზავნის პირადი ბმულების ნახვა არ შეუძლიათ; ისინი მხოლოდ ხედავენ, გამოყენებულია თუ არა ბარათი."),
        ("QR ბმულები და გაზიარება", None, "გამგზავნს ცალკე პირადი ბმულიც აქვს. ვისაც ეს ბმული აქვს, შეუძლია ნახოს, გაიხსნა თუ არა მილოცვა და როდის გაიხსნა პირველად, ნახოს რეაქცია და პასუხი და მართოს გამგზავნის გვერდი. შეინახეთ ის მხოლოდ თქვენთვის და ადრესატს ნუ გაუგზავნით. გამგზავნს ამ გვერდზე ბმულის შეცვლა ან გათიშვა ნებისმიერ დროს შეუძლია; ამის შემდეგ ადრინდელი ბმულები ყველა მოწყობილობაზე წყვეტს მუშაობას. ადრესატის ბმული და QR კოდი გამგზავნის გვერდზე წვდომას არასოდეს იძლევა."),
        ("QR ბმულები და გაზიარება", None, "თუ ადრესატი ხართ და რეაქციას ან პასუხს გაგზავნით, მას მხოლოდ მილოცვის გამგზავნი ნახავს. მილოცვის სხვა გამხსნელებს ის არ უჩანთ. გაგზავნა ნებაყოფლობითია. მისი წაშლა ნებისმიერ დროს შეგიძლიათ მოგვთხოვოთ."),
        ("მომწოდებლები: Resend", "ელფოსტის გაგზავნა მხოლოდ პარტნიორებისა და ადმინისტრატორებისთვის (შესვლისა და მოწვევის ბმულები)", "ელფოსტის გაგზავნა პარტნიორებისა და ადმინისტრატორებისთვის (შესვლისა და მოწვევის ბმულები) და იმ გამგზავნებისთვის, რომლებმაც ეს მოითხოვეს (დადასტურების კოდი, პირადი ბმული და შეტყობინებები)"),
        ("ელფოსტა", "მომხმარებლებს (გამგზავნსა და ადრესატს) ელფოსტას არ ვუგზავნით.", "გამგზავნს ელფოსტას მხოლოდ მაშინ ვუგზავნით, თუ თავის პირად გვერდზე მისამართს თავად მიუთითებს და ამაზე თანხმობას განაცხადებს. ამ წერილებში მილოცვა, რეაქცია და პასუხის ტექსტი არასოდეს წერია. ადრესატს ელფოსტას არ ვუგზავნით."),
        ("მონაცემების გადაცემა აშშ-ში", "Resend-ის მეშვეობით ელფოსტა მხოლოდ პარტნიორებსა და ადმინისტრატორებს ეგზავნება და მუშავდება აშშ-ში, რომელიც ამ ნუსხაში არ შედის. მას ვაგზავნით მხოლოდ თითოეული პარტნიორისა და ადმინისტრატორის წერილობითი თანხმობით, მას შემდეგ, რაც მათ ამ გადაცემის რისკების შესახებ ვაცნობებთ.",
         "Resend-ის მეშვეობით ელფოსტა მხოლოდ პარტნიორებს, ადმინისტრატორებსა და იმ გამგზავნებს ეგზავნებათ, რომლებმაც ეს მოითხოვეს, და მუშავდება აშშ-ში, რომელიც ამ ნუსხაში არ შედის. მას ვაგზავნით მხოლოდ თითოეული მათგანის წერილობითი თანხმობით, მას შემდეგ, რაც მათ ამ გადაცემის რისკების შესახებ ვაცნობებთ; გამგზავნი თანხმობას ელექტრონულად, თავის პირად გვერდზე, პირველი წერილის გაგზავნამდე გასცემს, ჩვენ კი მის დროსა და ტექსტს ვინახავთ."),
        ("ქუქი-ფაილები: რედაქტირების გასაღები", ["qr_edit_…", "მილოცვის რედაქტირების თქვენი პირადი წვდომა გადახდამდე; შემდეგ კი საშუალებას გაძლევთ, ნახოთ შენიშვნა „თქვენ მიერ გაგზავნილი“", "{{fact.editAccessDays}} დღე"],
         ["qr_edit_…", "მილოცვის რედაქტირების თქვენი პირადი წვდომა გადახდამდე; შემდეგ კი ამ ბრაუზერში გიჩვენებთ შენიშვნას „თქვენ მიერ გაგზავნილი“, რეაქციასა და პასუხს და თქვენს პირად გვერდს", "გააქტიურებამდე {{fact.editAccessDays}} დღე; გააქტიურების შემდეგ ბოლო ვიზიტიდან არაუმეტეს 1 წელი"]),
        ("ქუქი-ფაილები: გამგზავნის პირადი გვერდი", None, ["qr_sender_…", "ხსნის თქვენს პირად გვერდს იმ მოწყობილობაზე, სადაც პირადი ბმული გამოიყენეთ; მოქმედებს მხოლოდ მანამ, სანამ ეს ბმული ძალაშია", "1 წელი"]),
        ("ქუქი-ფაილები: გამგზავნის პირადი გვერდი", None, ["qr_online_gifts", "იმახსოვრებს ამ ბრაუზერში დაწყებულ ონლაინ მილოცვებს, რომ მათი ხელახლა პოვნა შეძლოთ", "180 დღე"]),
        ("ქუქი-ფაილები: გამგზავნის პირადი გვერდი", None, ["qr_currency", "იმახსოვრებს თქვენ მიერ არჩეულ ვალუტას", "1 წელი"]),
        ("ქუქი-ფაილები: გამგზავნის პირადი გვერდი", None, ["qr_cur_tz", "ქვეყნის კოდი, რომელსაც თქვენი ბრაუზერი საკუთარი დროის სარტყლის პარამეტრით ადგენს, რომ შესაბამისი ვალუტა შემოგთავაზოთ", "30 დღე"]),
        ("შენახვის ვადა", None, "რეაქციები, პასუხები, პირველი გახსნის დრო და გამგზავნის პირადი ბმულები (ჰეშის სახით) იმდენ ხანს ინახება, რამდენსაც თავად მილოცვა. შეცვლილი ან გათიშული ბმული დაუყოვნებლივ იშლება."),
        ("შენახვის ვადა", None, "გამგზავნის ელფოსტის მისამართი ინახება, სანამ გამგზავნი მას თავის პირად გვერდზე არ წაშლის ან წაშლას არ მოგვთხოვს. შეტყობინებების ან პირადი ბმულის გათიშვა შეტყობინებებს აჩერებს, მაგრამ დადასტურებულ მისამართს არ შლის; მას „ელფოსტის წაშლა“ შლის. მისამართს, რომელიც არ დადასტურებულა, შეტყობინებები არ ეგზავნება და ის ბმულის გათიშვისას ან თქვენი მოთხოვნით იშლება."),
        ("თანხმობის გამოხმობა", "თუ დამუშავება თქვენს თანხმობას ეფუძნება, მისი გამოხმობა ნებისმიერ დროს შეგიძლიათ.", "თუ დამუშავება თქვენს თანხმობას ეფუძნება, მისი გამოხმობა ნებისმიერ დროს შეგიძლიათ. გამგზავნს ელფოსტაზე თანხმობის გამოხმობა თავის პირად გვერდზე მისამართის წაშლით შეუძლია."),
    ],
}

PARAGRAPHS = {"QR links and sharing", "QR ბმულები და გაზიარება"}

# New rows / paragraphs go right after this existing text, in the order listed above.
ANCHORS = {
    "en": {"What we collect: sender": "Making sure only you can edit your greeting before paying", "Legal bases: consent": "usage statistics and evidence in payment disputes;",
           "QR links and sharing": "Before payment, a draft can only be edited from the device that started it.", "Cookies: private sender page": "up to 1 year from your last visit after activation",
           "Retention": "Greetings, their media and unpaid drafts are kept until they are deleted at your request."},
    "ka": {"რა მონაცემებს ვაგროვებთ: გამგზავნი": "რომ გადახდამდე მილოცვის რედაქტირება მხოლოდ თქვენ შეძლოთ", "სამართლებრივი საფუძვლები: თანხმობა": "გამოყენების სტატისტიკა და მტკიცებულება გადახდის დავისას;",
           "QR ბმულები და გაზიარება": "გადახდამდე პროექტის რედაქტირება მხოლოდ იმ მოწყობილობიდან შეიძლება, რომლითაც ის დაიწყო.", "ქუქი-ფაილები: გამგზავნის პირადი გვერდი": "გააქტიურების შემდეგ ბოლო ვიზიტიდან არაუმეტეს 1 წელი",
           "შენახვის ვადა": "მილოცვები, მათი მედიაფაილები და გადაუხდელი პროექტები ინახება, სანამ თქვენი მოთხოვნით არ წაიშლება."},
}

NOTICE = {
    "en": ("Planned changes: private sender page", "From {d} this policy will describe: the sender’s private link and page, where the sender sees whether and when the greeting was first opened and can replace or turn off the link; the optional reaction and reply a recipient can send, shown only to the sender; the cookies that keep the sender’s access on a device for up to 1 year; optional emails to a sender who enters an address and agrees (confirmation code, private link and notifications), sent through Resend and processed in the United States; how long this data is kept, how it is deleted and how consent is withdrawn; and it will list three cookies already in use that remember online greetings started in your browser and your currency. The private page and the emails will not be switched on before that date. Recipients can already choose to send a reaction and a reply, and an active greeting’s sender already keeps access in their own browser for up to 1 year."),
    "ka": ("დაგეგმილი ცვლილებები: გამგზავნის პირადი გვერდი", "ცვლილებები ძალაში შევა: {d}. ამ თარიღიდან ამ პოლიტიკაში აღიწერება: გამგზავნის პირადი ბმული და გვერდი, სადაც გამგზავნი ხედავს, გაიხსნა თუ არა მილოცვა და როდის გაიხსნა პირველად, და შეუძლია ბმულის შეცვლა ან გათიშვა; ადრესატის ნებაყოფლობითი რეაქცია და პასუხი, რომელსაც მხოლოდ გამგზავნი ხედავს; ქუქი-ფაილები, რომლებიც გამგზავნის წვდომას მოწყობილობაზე 1 წლამდე ინახავს; ნებაყოფლობითი წერილები გამგზავნისთვის, რომელიც მისამართს მიუთითებს და თანხმობას განაცხადებს (დადასტურების კოდი, პირადი ბმული და შეტყობინებები), გაგზავნილი Resend-ის მეშვეობით და დამუშავებული აშშ-ში; ასევე ამ მონაცემების შენახვის ვადა, წაშლისა და თანხმობის გამოხმობის წესი. ცხრილს დაემატება სამი ქუქი-ფაილიც, რომლებიც უკვე გამოიყენება და ბრაუზერში დაწყებულ ონლაინ მილოცვებსა და ვალუტას იმახსოვრებს. პირადი გვერდი და წერილები ამ თარიღამდე არ ჩაირთვება. ადრესატს რეაქციისა და პასუხის გაგზავნა უკვე შეუძლია, აქტიური მილოცვის გამგზავნს კი წვდომა საკუთარ ბრაუზერში უკვე 1 წლამდე უნარჩუნდება."),
}
MONTHS = {"en": "January February March April May June July August September October November December".split(),
          "ka": "იანვარი თებერვალი მარტი აპრილი მაისი ივნისი ივლისი აგვისტო სექტემბერი ოქტომბერი ნოემბერი დეკემბერი".split()}
LEAD_END = {"en": "and the rights you have.", "ka": "და რა უფლებები გაქვთ."}
CARD_NOTE_END = {"en": "private link and QR code of an online greeting.", "ka": "პირად ბმულსა და QR კოდსაც ნიშნავს."}
POINTER = {"en": " Planned changes to this policy are announced in “Changes to this policy” below.",
           "ka": " ამ პოლიტიკის დაგეგმილი ცვლილებების შესახებ იხილეთ ქვემოთ, ნაწილში „ცვლილებები ამ პოლიტიკაში“."}
MATERIAL = {"en": "We announce material changes on this page at least 14 days", "ka": "არსებითი ცვლილებების შესახებ ამ გვერდზე გაცნობებთ"}


def spoken(d, l):
    return f"{d.day} {MONTHS[l][d.month - 1]} {d.year}" if l == "en" else f"{d.day} {MONTHS[l][d.month - 1]}, {d.year}"


def notice(l, d):
    title, text = NOTICE[l]
    return {"type": "callout", "tone": "important", "title": title, "text": text.format(d=spoken(d, l))}


def js(v):
    return json.dumps(v, ensure_ascii=False)


def row(v):
    return "[" + ", ".join(js(c) for c in v) + "]" if isinstance(v, list) else js(v)


def block(v):
    return "{ " + ", ".join(f"{js(k)}: {js(x)}" for k, x in v.items()) + " }"


def edit(s, l, step, eff):
    """Works on the privacy part of the file only, line by line: one list item or table row per line."""
    start = s.index('\n  "privacy": {')
    head, body = s[:start], s[start:]
    end = body.find("\n  },", 1)
    body, tail = (body, "") if end < 0 else (body[:end], body[end:])

    def once(old, new):
        nonlocal body
        assert body.count(old) == 1, (l, step, body.count(old), old[:80])
        body = body.replace(old, new)

    def after(anchor, new, paragraph):
        """A new table row or paragraph on its own line, or a new item in an inline list."""
        nonlocal body
        if isinstance(new, str) and not paragraph:
            once(anchor + '"', anchor + '", ' + js(new))
            return
        lines = body.split("\n")
        at = [i for i, x in enumerate(lines) if anchor in x]
        assert len(at) == 1, (l, step, len(at), anchor[:80])
        i = at[0]
        pad = lines[i][: len(lines[i]) - len(lines[i].lstrip())]
        had = lines[i].endswith(",")
        lines[i] += "" if had else ","
        lines.insert(i + 1, pad + (row(new) if isinstance(new, list) else block({"type": "p", "text": new})) + ("," if had else ""))
        body = "\n".join(lines)

    if step == "announce":
        lines = body.split("\n")
        at = [i for i, x in enumerate(lines) if MATERIAL[l] in x]
        assert len(at) == 1, (l, "material paragraph")
        pad = lines[at[0]][: len(lines[at[0]]) - len(lines[at[0]].lstrip())]
        lines.insert(at[0], pad + block(notice(l, eff)) + ",")  # before it, so privacy_steps.py step2 still matches
        body = "\n".join(lines)
    elif step == "pointer":
        once(CARD_NOTE_END[l] + '"', CARD_NOTE_END[l] + POINTER[l] + '"')
    elif step == "apply":
        lines = body.split("\n")
        at = [i for i, x in enumerate(lines) if x.strip() == block(notice(l, eff)) + ","]
        assert len(at) == 1, (l, "notice not found with this date")
        del lines[at[0]]
        body = "\n".join(lines)
        once(POINTER[l] + '"', '"')
        last = {}  # section -> the text a further addition to it follows
        for where, old, new in EDITS[l]:
            if old is None:
                after(last.get(where) or ANCHORS[l][where], new, where in PARAGRAPHS)
            else:
                once(row(old) if isinstance(old, list) else js(old)[1:-1], row(new) if isinstance(new, list) else js(new)[1:-1])
            last[where] = row(new) if isinstance(new, list) else js(new)[1:-1]
    else:
        raise SystemExit("step must be announce, pointer or apply")
    out = head + body + tail
    json.loads(out)
    return out


def main():
    root, step = sys.argv[1:3]
    eff = date.fromisoformat(sys.argv[3]) if len(sys.argv) > 3 else None
    if step != "pointer" and eff is None:
        raise SystemExit("the effective date (YYYY-MM-DD) is required")
    if step == "announce":
        if len(sys.argv) < 5:
            raise SystemExit("the notice date (YYYY-MM-DD) is required")
        first = date.fromisoformat(sys.argv[4]) + timedelta(days=15)
        if eff < first:
            raise SystemExit(f"too early: {first} is the first possible date")
    paths = {l: f"{root}/src/messages/site/{l}.json" for l in ("en", "ka")}
    done = {l: edit(open(p, encoding="utf-8").read(), l, step, eff) for l, p in paths.items()}
    for l, p in paths.items():
        open(p, "w", encoding="utf-8").write(done[l])
    print(step, "applied")


if __name__ == "__main__":
    main()

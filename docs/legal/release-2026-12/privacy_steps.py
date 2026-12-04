# -*- coding: utf-8 -*-
"""Two-step privacy release (Privacy §14: material changes announced >= 14 days ahead).

  python3 -I docs/legal/release-2026-12/privacy_steps.py <repo> step1 <T0> <T14>
      Privacy text = the live text (f8054a2) + an announcement of the planned changes taking effect on <T14>.
  python3 -I docs/legal/release-2026-12/privacy_steps.py <repo> step2 <T0> <T14>
      Applies the announced changes and removes the announcement (deploy on/after <T14>, with LEGAL_EFFECTIVE_DATE=<T14>).

Dates as YYYY-MM-DD. Every edit must match exactly once, otherwise nothing is written.
Terms, Delivery/Refunds and the checkout consent are not touched here (they apply to new orders from T0).
"""
import json, sys, datetime

root, step, t0, t14 = sys.argv[1:5]
d0, d14 = datetime.date.fromisoformat(t0), datetime.date.fromisoformat(t14)
# Privacy §14: "at least 14 days before they take effect". Counted as 14 FULL days: neither the day of
# publication (T0) nor the day of effect (T14) counts, so T14 >= T0 + 15.
assert (d14 - d0).days - 1 >= 14, "at least 14 full days must lie between publication (T0) and effect (T14): T14 >= T0 + 15"

KA_MONTHS = ["იანვრიდან", "თებერვლიდან", "მარტიდან", "აპრილიდან", "მაისიდან", "ივნისიდან", "ივლისიდან", "აგვისტოდან", "სექტემბრიდან", "ოქტომბრიდან", "ნოემბრიდან", "დეკემბრიდან"]
EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
ka_from = f"{d14.year} წლის {d14.day} {KA_MONTHS[d14.month - 1]}"
en_from = f"{d14.day} {EN_MONTHS[d14.month - 1]} {d14.year}"

# (live text, text after the change) — the three privacy amendments of the 2026-12-04 review (A1, A4, A5).
CHANGES = {
    "en": [
        ("when you create, pay for or open a greeting, or use a partner account, and the rights you have.",
         "when you create, pay for or open a greeting (on a QR Starr card or as an online greeting delivered by link), or use a partner account, and the rights you have. In this policy, “card” also means the private link and QR code of an online greeting."),
        ("You can also lodge a complaint with the State Audit Office of Georgia.",
         "You can also lodge a complaint with the State Audit Office of Georgia. If you live in another country, you may also have the right to complain to the data protection authority of that country."),
        ("We answer within the time limits set by the Law of Georgia on Personal Data Protection and tell you if we need more time where the law allows it.",
         "We answer within 10 working days (a request to restrict (block) processing: within 3 working days), as the Law of Georgia on Personal Data Protection requires. In special cases the law allows up to 10 more working days; if we need them, we tell you why. Requests are free of charge."),
    ],
    "ka": [
        ("როცა მილოცვას ქმნით, იხდით ან ხსნით, ან პარტნიორის ანგარიშით სარგებლობთ, და რა უფლებები გაქვთ.",
         "როცა მილოცვას ქმნით, იხდით ან ხსნით (QR Starr-ის ბარათზე ან ბმულით მიწოდებული ონლაინ მილოცვის სახით), ან პარტნიორის ანგარიშით სარგებლობთ, და რა უფლებები გაქვთ. ამ პოლიტიკაში „ბარათი“ ონლაინ მილოცვის პირად ბმულსა და QR კოდსაც ნიშნავს."),
        ("ასევე შეგიძლიათ საჩივრით მიმართოთ საქართველოს სახელმწიფო აუდიტის სამსახურს.",
         "ასევე შეგიძლიათ საჩივრით მიმართოთ საქართველოს სახელმწიფო აუდიტის სამსახურს. თუ სხვა ქვეყანაში ცხოვრობთ, შესაძლოა გქონდეთ ამ ქვეყნის პერსონალურ მონაცემთა დაცვის ორგანოსთვის საჩივრით მიმართვის უფლებაც."),
        ("გიპასუხებთ „პერსონალურ მონაცემთა დაცვის შესახებ“ საქართველოს კანონით დადგენილ ვადებში, ხოლო თუ კანონი დამატებით დროს დაუშვებს და ის დაგვჭირდება, ამის შესახებ გაცნობებთ.",
         "გიპასუხებთ 10 სამუშაო დღის განმავლობაში (დამუშავების შეზღუდვის (დაბლოკვის) მოთხოვნაზე — 3 სამუშაო დღის განმავლობაში), როგორც ამას „პერსონალურ მონაცემთა დაცვის შესახებ“ საქართველოს კანონი მოითხოვს. განსაკუთრებულ შემთხვევებში კანონი დამატებით არაუმეტეს 10 სამუშაო დღეს უშვებს; თუ ის დაგვჭირდება, მიზეზს გაცნობებთ. მოთხოვნა უფასოა."),
    ],
}

LEAD_END = {"en": "and the rights you have.", "ka": "და რა უფლებები გაქვთ."}
POINTER = {
    "en": f" Planned changes from {en_from} are announced in “Changes to this policy” below.",
    "ka": f" {ka_from} დაგეგმილი ცვლილებების შესახებ იხილეთ ქვემოთ, ნაწილში „ცვლილებები ამ პოლიტიკაში“.",
}
LAST_P = {
    "en": '{ "type": "p", "text": "We announce material changes on this page at least 14 days before they take effect, unless a change is required by law." }',
    "ka": '{ "type": "p", "text": "არსებითი ცვლილებების შესახებ ამ გვერდზე გაცნობებთ ძალაში შესვლამდე არანაკლებ 14 დღით ადრე, გარდა იმ შემთხვევისა, როცა ცვლილებას კანონი მოითხოვს." }',
}
NOTICE = {
    "en": {"type": "callout", "tone": "important", "title": f"Planned changes from {en_from}",
           "text": "This policy will then: state expressly that it also covers online greetings delivered by link, and that “card” also means an online greeting’s private link and QR code; state our response times for your requests (10 working days; a request to restrict (block) processing: 3 working days; in special cases up to 10 more working days, with reasons) and that requests are free of charge; and mention that if you live in another country, you may also complain to that country’s data protection authority. These changes do not change what data we collect, why we use it, who receives it or how long we keep it. Until then, the text on this page applies."},
    "ka": {"type": "callout", "tone": "important", "title": f"დაგეგმილი ცვლილებები {ka_from}",
           "text": "ამ პოლიტიკაში: პირდაპირ ჩაიწერება, რომ ის ბმულით მიწოდებულ ონლაინ მილოცვასაც მოიცავს და რომ „ბარათი“ ონლაინ მილოცვის პირად ბმულსა და QR კოდსაც ნიშნავს; მიეთითება თქვენს მოთხოვნებზე პასუხის ვადები (10 სამუშაო დღე; დამუშავების შეზღუდვის (დაბლოკვის) მოთხოვნაზე — 3 სამუშაო დღე; განსაკუთრებულ შემთხვევებში დამატებით არაუმეტეს 10 სამუშაო დღე, მიზეზის მითითებით) და რომ მოთხოვნა უფასოა; ასევე აღინიშნება, რომ თუ სხვა ქვეყანაში ცხოვრობთ, შესაძლოა ამ ქვეყნის პერსონალურ მონაცემთა დაცვის ორგანოსაც მიმართოთ. ეს ცვლილებები არ ცვლის, რა მონაცემებს ვაგროვებთ, რისთვის ვიყენებთ, ვის გადაეცემა ან რამდენ ხანს ვინახავთ. მანამდე მოქმედებს ამ გვერდზე მოცემული ტექსტი."},
}


def notice_line(l):
    return "          " + json.dumps(NOTICE[l], ensure_ascii=False).replace('{"', '{ "').replace('"}', '" }').replace('", "', '", "').replace('": "', '": "')


for l in ("en", "ka"):
    p = f"{root}/src/messages/site/{l}.json"
    s = open(p, encoding="utf-8").read()

    def rep(old, new):
        global s
        n = s.count(old)
        assert n == 1, (l, step, n, old[:70])
        s = s.replace(old, new)

    if step == "revert-to-live":  # branch state (all applied, no notice) -> live privacy text
        for live, new in CHANGES[l]:
            rep(new, live)
    elif step == "step1":  # live privacy text -> live + announcement
        rep(LEAD_END[l] + '",', LEAD_END[l] + POINTER[l] + '",')
        rep(LAST_P[l] + "\n", LAST_P[l] + ",\n" + notice_line(l) + "\n")
    elif step == "unstep1":  # remove an announcement made with these dates (to re-announce with other dates)
        rep(LEAD_END[l] + POINTER[l] + '",', LEAD_END[l] + '",')
        rep(LAST_P[l] + ",\n" + notice_line(l) + "\n", LAST_P[l] + "\n")
    elif step == "step2":  # live + announcement -> changes in force, announcement removed
        rep(LEAD_END[l] + POINTER[l] + '",', LEAD_END[l] + '",')
        rep(LAST_P[l] + ",\n" + notice_line(l) + "\n", LAST_P[l] + "\n")
        for live, new in CHANGES[l]:
            rep(live, new)
    else:
        raise SystemExit("step must be revert-to-live, step1, unstep1 or step2")
    json.loads(s)
    open(p, "w", encoding="utf-8").write(s)
print(step, "applied", en_from)

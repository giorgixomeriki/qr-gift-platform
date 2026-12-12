# Etsy policy inquiry: ready to send

**Status: final text, NOT sent.** The owner sends it personally from their own Etsy account: etsy.com/help → sign in → *Contact support* (topic: "Policies / Listing an item"). Paste the subject and body as they are. No personal details are needed in the message; Etsy sees the account it is sent from.
Do **not** open the shop, pay the set-up fee or publish listings before a written answer arrives. Save the reply (screenshot + PDF) in `docs/international/evidence/` (create the folder locally; do not commit personal data).

---

**Subject:** Policy confirmation before opening a shop: personalized digital greeting delivered with a QR code that opens the buyer's own greeting

Hello,

I am about to open an Etsy shop from Georgia (payouts through Payoneer) and would like written confirmation that my product complies with Etsy's policies before I list anything.

**What I sell.** Personalized digital greetings, made to order. The buyer picks one of my original designs (illustrations and envelope animations I own) and gives me their message through the personalization box. If they wish, they send up to three photos through Etsy Messages. I build the greeting, send a preview image through Etsy Messages, and after their approval I complete the order as a digital download. Planned prices: USD 12.99 for a design-based greeting, USD 16.99 for a custom design.

**What the buyer receives.** (1) A printable PDF card with their design and a QR code, (2) the QR code as a PNG image, (3) a one-page instruction sheet. The QR code and a matching private link open the finished greeting, an animated envelope with the buyer's message and photos, in a phone browser on my own website. That page shows only the greeting the buyer paid for: no prices, no other products, no checkout, no newsletter or contact form. All payment happens on Etsy and all communication goes through Etsy Messages.

**My questions:**

1. Is a QR code or link inside the delivered files, which opens the buyer's own purchased greeting on my website, allowed? I have read the Off-Platform Transactions section ("We don't allow using a QR code to direct members off Etsy"). I understand it as preventing sales outside Etsy, which my product does not do, but I would like your confirmation.
2. May I give the buyer, at no extra charge, a private page where they can add their own short voice recording or video to the greeting they bought on Etsy, if nothing is offered for sale on that page?
3. For a seller in Georgia paid through Payoneer: what is the one-time shop set-up fee, and in which currency will my payment account be, so I can list in that currency?
4. Can buyers send audio and video files as attachments in Etsy Messages?
5. For made-to-order digital items completed manually (not instant downloads), does Etsy collect and remit VAT or sales tax where required, as it does for instant downloads?

I can send example files or screenshots if helpful. Thank you for your help.

Kind regards,
QR Starr

---

## Reply handling
| Etsy answer on Q1 | Next step |
|---|---|
| Allowed | Owner opens the shop; turn on `MARKETPLACE_ORDERS_ENABLED=1` only after the marketplace release is deployed and reviewed |
| Allowed without the link/QR (file only) | Switch to fulfilment model "file-only" in `ETSY_FULFILLMENT_MODELS.md`; re-plan |
| Not allowed | Do not open the shop; focus on direct sales (`DIRECT_SALES_EVALUATION.md`) |
| Unclear / generic answer | Reply asking for a yes/no on Q1 specifically; do not proceed on an unclear answer |

# Etsy fulfillment models: evaluation and recommendation

Date: 2026-12-03 · Policy sources: `ETSY_ELIGIBILITY_AND_POLICIES.md` (R-numbers below).
Product facts are from production code 8a66dc9: 9 designs; message ≤ 600 characters; ≤ 3 photos (15 MB); 1 video (50 MB); 1 voice message (≤ 60 s); song link; optional scheduled reveal with countdown; availability 12 months after activation; online-gift delivery = QR PNG/SVG + A5 PDF card (KA/EN) + link.

## 1. The core tension

Etsy sells **files** and forbids **access to apps**, **gift cards** and **QR codes that "direct members off Etsy"** (R16–R18).
QR STARR's product is a **hosted, interactive greeting** that opens from a QR code or link on qrapp.ge.
The only plausible Etsy framing is: *the seller designs a personalized greeting, and the buyer receives the finished item as files* (a print-ready card with the QR, and the QR image). The hosted page is the content those files point to, not a store.
Whether Etsy accepts the QR or link part is **unconfirmed** (R18). Everything below depends on that answer.

## 2. Comparison

Scores: ●●● good · ●● medium · ● poor.

| Criterion | A: Seller-prepared personalized greeting | B: Self-service personalization link | C: Downloadable QR gift card (pre-made) | D: Redeemable code or gift |
|---|---|---|---|---|
| What the buyer gets | Seller builds the greeting from the buyer's text (and photos), sends a preview, then delivers PDF card + PNG QR via **Complete order** | A private link to build the greeting themselves on qrapp.ge | A file with a QR to a ready, generic greeting, or one finished after purchase | A code to redeem later on qrapp.ge |
| Etsy policy fit | ●● Fits "custom design sold as digital files" (R13, R15, R16). **Open:** QR/link inside the file (R18) | ● Looks like "access to software or app" (R17) and directs the buyer off Etsy to do the work (R18) | ● A generic QR to an external page is the clearest case of "QR code to direct members off Etsy"; it is also not really personalized | ✕ "Gift cards", "referral codes" and app access are prohibited (R17) |
| Customer experience | ●● No account and no app. The buyer writes a message on Etsy and approves a preview. Voice and video depend on Etsy Messages (R29) | ●●● The full studio, all media, done in minutes | ● Weak: no personal content | ●● Familiar, but not allowed |
| Technical complexity | ●● Small: admin creates a marketplace gift, the existing wizard and renderer are reused, PDF/PNG already exist (`lib/online-gift/card-pdf.ts`, `download.ts`) | ●● Same as A plus a buyer-facing claim flow | ●●● Trivial | ●● Code issuance and redemption |
| Fulfillment effort | ● About 15 min per order (manual) | ●●● About 2 min | ●●● About 0 | ●●● About 0 |
| Refund handling | ●● Etsy refund → admin marks REFUNDED → Refund Model C suspends the greeting | ●● Same | ●● Same | ● Redemption state |
| Fraud risk | ●●● Low: seller verifies a paid Etsy receipt before activating | ●● Claim links can be shared or replayed (mitigated by one-time tokens) | ●● | ● Code leakage and resale |
| External-link exposure | ● One link (the recipient greeting), inside the deliverable | ● Two links (edit + recipient) | ● One link, and it is the whole product | ● Redemption site |
| Automation potential | ●● order.paid webhook → draft created; preview and completion stay manual (no documented API to complete digital orders) | ●●● Fully automatable | ●●● | ●●● |
| Commercial viability | ●● Premium, made-for-you positioning supports $12.99+; capped by labor | ●●● Scales, but unlikely to be allowed | ● Commodity, low price | ✕ |

## 3. Recommendation

**Model A (seller-prepared personalized greeting, listed as a made-to-order digital download) is the safest commercially viable model, conditional on Etsy confirming that the deliverable may contain a QR code or link to the purchased greeting.**

Rules for Model A, so it never looks like fee avoidance:
1. All payment happens on Etsy. The greeting pages carry no price, no checkout and no link to qrapp.ge's shop. (Verified: the recipient renderer shows "Made with QR STARR" as plain text, not a link.)
2. No email or phone is requested. All communication goes through Etsy Messages.
3. The buyer receives **files** via *Complete order*: the A5 card PDF (with the QR), the QR PNG, and a one-page "How to open" PDF. The listing says plainly that the greeting opens in a phone browser from that QR and link.
4. Personalization comes from Etsy's personalization box (recipient name, message, sign-off, design notes) plus photos sent as Etsy Message attachments. **Video and voice are offered only if Etsy confirms that Messages can carry them (R29).** Until then, listings promise message + photos only and describe voice and video as "not included".
5. Marketplace gifts are kept separate from Georgian sales (own channel, 0 partner commission, own reporting; see the architecture doc).

**If Etsy says no to the QR/link:** do not sell the core product on Etsy. Options:
- (a) use Pinterest, Instagram and TikTok to send traffic to qrapp.ge directly, once BOG confirms foreign-card acceptance (`INTERNATIONAL_PAYMENTS.md`);
- (b) on Etsy, sell only a fully self-contained file product (for example a printable PDF letter in QR STARR's designs, without a QR). That is a different, low-price product and is not recommended as the brand's entry point.

**Model B** would give the best experience. Ask Etsy about it explicitly (question 2), but do not build it until Etsy answers in writing.

## 4. Order flow under Model A (customer view)
1. Buyer picks a design listing and fills in the personalization box: recipient's first name, message (≤ 600 characters), sign-off, optional reveal date.
2. Order confirmation message (template in `ETSY_SHOP_SETUP.md`): asks for up to 3 photos as Message attachments and states the preview timing.
3. Seller builds the greeting and sends a **preview video or screenshots in Etsy Messages**. The QR is not shared yet.
4. Buyer approves, or asks for one round of changes.
5. Seller activates the greeting and completes the order with the PDF card, QR PNG and "How to open" PDF.
6. The buyer gives the recipient the printed card, or sends the QR image or link. The greeting is available for 12 months from activation.

## 5. Risks specific to Model A
- **Text-only personalization** is weaker than QR STARR's full studio. Mitigation: designs and preview quality do the work; voice and video only if Etsy allows.
- **The "scan the card again" ending text** in some designs assumes a physical partner card (`greeting.closingBody`, seen in the Create Your Own ending). Fine for printed cards; needs a neutral variant for link-only gifts. Owner copy decision.
- **Edits after activation are not supported**. The preview step must be explicit.
- **Scheduled reveal**: the recipient sees a countdown until the date. State this in the listing.

## 6. Draft inquiry to Etsy Support (do not send without owner approval)

> **Subject:** Policy question before opening a shop: personalized digital greeting delivered as a file containing a QR code
>
> Hello,
>
> I am preparing to open an Etsy shop from Georgia (onboarding through Payoneer) and would like to confirm that my product complies with your policies before I list it.
>
> **The product.** I design and sell personalized digital greetings. The buyer chooses one of my original designs and gives me the text through the personalization box (and, optionally, photos through Etsy Messages). I build the greeting, send a preview through Etsy Messages and, once approved, complete the order as a made-to-order digital download. The files are: (1) a printable PDF card with the buyer's design and a QR code, (2) the QR code as a PNG image, and (3) a short instruction sheet.
>
> **How it opens.** The QR code and an accompanying link open the finished greeting (an animated envelope with the buyer's message and photos) in a phone's web browser on my own website. The page shows only the purchased greeting: no prices, no products, no checkout, no request for contact details. All payment takes place on Etsy, and all communication goes through Etsy Messages.
>
> **My questions:**
> 1. Is a QR code or link inside the delivered file that opens the buyer's purchased greeting on my website allowed under the Off-Platform Transactions Policy ("We don't allow using a QR code to direct members off Etsy")? I understand that section to be about moving purchases off Etsy, which my design avoids, but I would like your confirmation.
> 2. Would it be acceptable to also give the buyer a private link, at no extra charge, where they can add their own voice recording or short video to the greeting they bought, if nothing is sold on that page?
> 3. As a Payoneer seller in Georgia, which currency will my payment account use, and what is the one-time set-up fee?
> 4. Are video and audio files supported as attachments in Etsy Messages?
> 5. For made-to-order digital orders completed manually, does Etsy collect and remit VAT or sales tax where applicable, as it does for instant downloads?
>
> Thank you. I am happy to share example files or screenshots.

Send it through Etsy Help (sign in, then Contact support). The owner sends it from their own account. Keep the written reply as evidence for the launch decision.

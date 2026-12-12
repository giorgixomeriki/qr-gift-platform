import { SenderReactionsCard } from "@/components/greeting/recipient-reactions";
import { reactionsEnabled } from "@/lib/greetings/reactions";
import { activeSenderToken, reactionForThisSender, senderAccessEnabled, senderLinkUrl, senderPagePath } from "@/lib/greetings/sender-access";
import { PrivateLink } from "@/components/sender/private-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { FileSvg } from "@phosphor-icons/react/dist/ssr/FileSvg";
import { ImageSquare } from "@phosphor-icons/react/dist/ssr/ImageSquare";
import { Eye } from "@phosphor-icons/react/dist/ssr/Eye";
import { loadOnlineDelivery } from "@/lib/online-gift/delivery";
import { generateQrSvg } from "@/lib/qr/asset";
import { PendingRefresh, RecipientLink } from "@/components/online-gift/delivery-actions";
import { PrintCardPanel } from "@/components/online-gift/print-card-panel";
import { printCardLocale } from "@/lib/online-gift/print-card/copy";
import "@/components/online-gift/online-gift.css";
import "@/components/online-gift/print-card.css";

/**
 * The gift-delivery screen of a direct online gift: the QR code, the
 * recipient link, copy and native share, the QR downloads (PNG, SVG) and the
 * printable "Your star" card — previewed from its template with the gift's
 * code in the circle, in Georgian or English, to print or download (PDF/PNG). Shown only to the gift's own sender
 * (edit-token cookie) and only once the database says the greeting is ACTIVE
 * — see lib/online-gift/delivery.ts. Never cached; never indexed. Not
 * behind ONLINE_GIFT_ENABLED: a gift already bought stays deliverable even
 * if new online gifts are switched off.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onlineGift.delivery");
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function OnlineGiftDeliveryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const delivery = await loadOnlineDelivery(token);
  const t = await getTranslations("onlineGift.delivery");
  const locale = await getLocale();

  if (delivery.kind === "not_found") notFound();

  if (delivery.kind === "no_access" || delivery.kind === "unavailable") {
    const key = delivery.kind === "no_access" ? "noAccess" : "unavailable";
    return (
      <div className="og" data-testid={`delivery-${delivery.kind}`}>
        <header className="og-head">
          <h1 className="og-title">{t(`${key}Title`)}</h1>
          <p className="og-lead">{t(`${key}Body`)}</p>
        </header>
      </div>
    );
  }

  if (delivery.kind === "draft") {
    return (
      <div className="og" data-testid="delivery-pending">
        <PendingRefresh />
        <header className="og-head">
          <h1 className="og-title">{t("pendingTitle")}</h1>
          <p className="og-lead">{t("pendingBody")}</p>
          <p className="og-fine mt-6">{t("pendingStill")}</p>
          <div className="og-actions">
            <a className="og-btn og-btn--outline" href={`/g/${delivery.publicToken}?step=checkout`}>
              {t("backToGift")}
            </a>
          </div>
        </header>
      </div>
    );
  }

  const qrSvg = await generateQrSvg(delivery.publicToken);
  const base = `/gift/${delivery.publicToken}`;
  const heldToken = await activeSenderToken(delivery.greetingId);
  const scheduledDate = delivery.scheduled
    ? new Intl.DateTimeFormat(locale === "ka" ? "ka-GE" : "en-GB", { dateStyle: "long", timeStyle: "short", timeZone: delivery.scheduled.timeZone }).format(delivery.scheduled.unlockAt)
    : null;
  const downloads = [
    { href: `${base}/qr?format=png`, label: t("png"), icon: ImageSquare, testId: "download-png" },
    { href: `${base}/qr?format=svg`, label: t("svg"), icon: FileSvg, testId: "download-svg" },
  ];

  return (
    <div className="og og-delivery" data-testid="delivery-ready">
      <div className="og-delivery__head">
        <p className="og-ready">
          <CheckCircle size={18} weight="fill" aria-hidden />
          {t("kicker")}
        </p>
        <h1 className="og-title">{t("title")}</h1>
        <p className="og-lead">{t("lead")}</p>
        {scheduledDate && (
          <p className="og-notice" data-testid="delivery-scheduled">
            {t("scheduledNote", { date: scheduledDate })}
          </p>
        )}
        {reactionsEnabled() && <SenderReactionsCard greetingId={delivery.greetingId} reaction={await reactionForThisSender(delivery.greetingId)} tone="page" />}
      </div>

      <div className="og-delivery__body">
        <RecipientLink
          url={delivery.recipientUrl}
          labels={{
            link: t("linkLabel"),
            copy: t("copy"),
            copied: t("copied"),
            share: t("share"),
            shareTitle: t("shareTitle"),
            shareText: t("shareText"),
          }}
        />

        {senderAccessEnabled() && <PrivateLink greetingId={delivery.greetingId} initialUrl={heldToken ? senderLinkUrl(heldToken) : null} pageHref={senderPagePath(delivery.greetingId)} />}

        <section className="og-downloads" aria-labelledby="og-downloads-title">
          <h2 id="og-downloads-title">{t("downloadsTitle")}</h2>
          <ul>
            {downloads.map(({ href, label, icon: Icon, testId }) => (
              <li key={href}>
                <a href={href} download data-testid={testId}>
                  <Icon size={22} aria-hidden />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <div className="og-notes">
          <p className="og-fine">{t("printTip")}</p>
          <p className="og-fine">{t("privateNote")}</p>
          {!senderAccessEnabled() && <p className="og-fine">{t("returnNote")}</p>}
        </div>
      </div>

      <aside className="og-ticket" aria-label={t("qrAlt")}>
        <p className="og-ticket__brand">QR STARR</p>
        {/* Server-generated from the gift's own URL by the qrcode library (Q level, 4-module quiet zone) — no user input in it. */}
        <div className="og-qr" role="img" aria-label={t("qrAlt")} data-testid="delivery-qr" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <p className="og-ticket__hint">{delivery.recipientUrl.replace(/^https?:\/\//, "")}</p>
        <div className="og-actions justify-center">
          <a className="og-btn og-btn--outline og-btn--small" href={`/g/${delivery.publicToken}`} data-testid="delivery-preview">
            <Eye size={16} aria-hidden />
            {t("preview")}
          </a>
        </div>
      </aside>

      <div className="og-delivery__card">
        <PrintCardPanel
          key={locale}
          base={base}
          initialLang={printCardLocale(locale)}
          labels={{
            title: t("cardTitle"),
            lead: t("cardLead"),
            langGroup: t("cardLangGroup"),
            langKa: t("cardLangKa"),
            langEn: t("cardLangEn"),
            back: t("cardBack"),
            front: t("cardFront"),
            backAlt: t("cardBackAlt"),
            frontAlt: t("cardFrontAlt"),
            print: t("cardPrint"),
            pdf: t("cardPdf"),
            png: t("cardPng"),
            pngError: t("cardPngError"),
          }}
        />
      </div>
    </div>
  );
}


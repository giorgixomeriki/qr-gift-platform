import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { RecipientLink } from "@/components/online-gift/delivery-actions";
import { SenderReactionNote } from "@/components/greeting/recipient-reactions";
import { PrivateLink } from "@/components/sender/private-link";
import { SenderEmail } from "@/components/sender/sender-email";
import { LocalMoment, RefreshStatus } from "@/components/sender/refresh-status";
import { loadSenderDashboard, senderAccessEnabled } from "@/lib/greetings/sender-access";
import { reactionsEnabled } from "@/lib/greetings/reactions";
import { senderEmailEnabled } from "@/lib/greetings/sender-email";
import { publicQrUrl } from "@/lib/qr/asset";

/**
 * The sender's private page for one greeting: is it active, was it opened,
 * the reaction and reply, the recipient link, the printable card (online
 * gifts) and their own private link. Shown only with the original browser's
 * edit-token cookie or a private link in force (migrations/0046); the id in
 * the address proves nothing, and an unknown one gives the same answer as
 * somebody else's. Never cached, never indexed (next.config.ts).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("senderAccess");
  return { title: { absolute: t("metaTitle") }, robots: { index: false, follow: false } };
}

export default async function SenderPage({ params, searchParams }: { params: Promise<{ greetingId: string }>; searchParams: Promise<{ paid?: string | string[] }> }) {
  if (!senderAccessEnabled()) notFound();
  const [{ greetingId }, { paid }] = await Promise.all([params, searchParams]);
  const [gift, t, tl, locale] = await Promise.all([loadSenderDashboard(greetingId), getTranslations("senderAccess"), getTranslations("onlineGift.delivery"), getLocale()]);

  if (!gift) {
    return (
      <div className="sp sp--narrow" data-testid="sender-no-access">
        <h1 className="sp-title">{t("open.noneTitle")}</h1>
        <p className="sp-lead">{t("open.noneBody")}</p>
      </div>
    );
  }

  const live = gift.status === "open" || gift.status === "scheduled";
  const justPaid = paid === "1" && live;
  const opensOn = gift.scheduled
    ? new Intl.DateTimeFormat(locale === "ka" ? "ka-GE" : "en-GB", { dateStyle: "long", timeStyle: "short", timeZone: gift.scheduled.timeZone }).format(gift.scheduled.unlockAt)
    : "";
  const statusText = {
    open: t("page.statusOpen"),
    scheduled: t("page.statusScheduled", { date: opensOn }),
    expired: t("page.statusExpired"),
    unavailable: t("page.statusUnavailable"),
  }[gift.status];
  const cardBase = gift.online && gift.publicToken ? `/gift/${gift.publicToken}` : null;

  return (
    <div className="sp" data-testid="sender-page" data-status={gift.status}>
      <p className="sp-kicker">{t("page.kicker")}</p>
      <h1 className="sp-title">{t(justPaid ? "page.paidTitle" : "page.title")}</h1>
      {live && <p className="sp-lead">{t(justPaid ? "page.paidLead" : "page.lead")}</p>}

      <div className="sp-grid">
        <div className="sp-col">
          <section className="sp-card" aria-labelledby="sp-status-title">
            <h2 id="sp-status-title" className="sp-card__title">
              {t("page.statusTitle")}
            </h2>
            <p className="sp-strong" data-testid="sender-status">
              {statusText}
            </p>
            {gift.status !== "unavailable" && (
              <dl className="sp-facts">
                {gift.activatedAt && (
                  <div>
                    <dt>{t("page.activated")}</dt>
                    <dd>
                      <LocalMoment iso={gift.activatedAt.toISOString()} />
                    </dd>
                  </div>
                )}
                {gift.status !== "scheduled" && (
                  <div data-testid="sender-opened" data-opened={gift.openedAt ? "yes" : "no"}>
                    <dt>{t(gift.openedAt ? "page.openedYes" : "page.openedNo")}</dt>
                    {gift.openedAt && (
                      <dd>
                        <LocalMoment iso={gift.openedAt.toISOString()} />
                      </dd>
                    )}
                  </div>
                )}
              </dl>
            )}
          </section>

          {gift.publicToken && (
            <section className="sp-card sp-card--recipient" aria-labelledby="sp-recipient-title">
              <h2 id="sp-recipient-title" className="sp-card__title">
                {t("page.recipientTitle")}
              </h2>
              <RecipientLink
                url={publicQrUrl(gift.publicToken)}
                labels={{ link: tl("linkLabel"), copy: tl("copy"), copied: tl("copied"), share: tl("share"), shareTitle: tl("shareTitle"), shareText: tl("shareText") }}
              />
              <p className="sp-text">
                {t("page.recipientNote")} {!gift.online && t("page.recipientCard")}
              </p>
              <a className="sp-link" href={`/g/${gift.publicToken}`} data-testid="sender-preview">
                {t("page.preview")}
              </a>
            </section>
          )}

          {cardBase && (
            <section className="sp-card" aria-labelledby="sp-card-title" data-testid="sender-print-card">
              <h2 id="sp-card-title" className="sp-card__title">
                {t("page.cardTitle")}
              </h2>
              <p className="sp-text">{t("page.cardLead")}</p>
              <div className="sp-actions">
                <a className="sp-btn" href={`${cardBase}/print?lang=${locale}`}>
                  {t("page.cardPrint")}
                </a>
                <a className="sp-btn" href={`${cardBase}/card?lang=${locale}`} download data-testid="sender-card-pdf">
                  {t("page.cardPdf")}
                </a>
              </div>
              <a className="sp-link" href={cardBase}>
                {t("page.cardMore")}
              </a>
            </section>
          )}
        </div>

        <div className="sp-col">
          {reactionsEnabled() && gift.status !== "unavailable" && (
            <section className="sp-card" aria-labelledby="sp-reaction-title" data-testid="sender-page-reaction" style={justPaid ? { order: 1 } : undefined}>
              <h2 id="sp-reaction-title" className="sp-card__title">
                {t("page.reactionTitle")}
              </h2>
              {gift.reaction ? (
                <>
                  <SenderReactionNote reaction={gift.reaction.reaction} reply={gift.reaction.reply} />
                  <p className="sp-text">
                    <LocalMoment iso={gift.reaction.updatedAt} label="reactionAt" />
                  </p>
                </>
              ) : (
                <p className="sp-text" data-testid="sender-reaction-waiting">
                  {t("page.reactionEmpty")}
                </p>
              )}
              <div className="sp-actions">
                <RefreshStatus />
              </div>
            </section>
          )}

          {live && <PrivateLink greetingId={gift.greetingId} initialUrl={gift.linkUrl} manage={{ viaLink: gift.via === "link" }} />}

          {((live && senderEmailEnabled()) || gift.email) && (
            <div style={justPaid ? { order: 2 } : undefined}>
              <SenderEmail greetingId={gift.greetingId} email={gift.email} notify={gift.notify} pendingEmail={gift.pendingEmail} canSend={live && senderEmailEnabled()} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

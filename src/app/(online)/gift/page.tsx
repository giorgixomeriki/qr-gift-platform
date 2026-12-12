import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { publicPageMetadata } from "@/lib/site/seo";
import { onlineGiftEnabled } from "@/lib/online-gift/flag";
import { startOnlineGiftAction } from "@/lib/online-gift/actions";
import { readRememberedGifts } from "@/lib/online-gift/session";
import { getOnlineDisplayPrice } from "@/lib/online-gift/price";
import { SELECTABLE_THEMES } from "@/lib/themes/registry";
import { formatMinorAmount } from "@/lib/format/money";
import { enabledCurrencies, requestCurrency } from "@/lib/currency/server";
import { CurrencySwitcher } from "@/components/greeting/currency-switcher";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { isOriginalSender } from "@/lib/greetings/recipient";
import { editTokenCookieName } from "@/lib/security/edit-token";
import "@/components/online-gift/online-gift.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onlineGift");
  return publicPageMetadata({ path: "/gift", title: t("metaTitle"), description: t("metaDescription"), absoluteTitle: true, indexable: onlineGiftEnabled() });
}

type Remembered = { token: string; status: "draft" | "ready" | "closed" };

/** The online gifts this browser started AND can still prove it owns (its edit-token cookie). Nothing else is listed. */
async function ownGifts(): Promise<Remembered[]> {
  const store = await cookies();
  const out: Remembered[] = [];
  for (const token of await readRememberedGifts()) {
    const r = await resolveQrState(token);
    if (r.kind === "not_found" || r.kind === "blocked" || r.kind === "available" || r.channel !== "DIRECT_ONLINE") continue;
    if (!(await isOriginalSender(r.greetingId, store.get(editTokenCookieName(r.greetingId))?.value))) continue;
    out.push({ token, status: r.kind === "draft" ? "draft" : r.kind === "active" || r.kind === "scheduled" ? "ready" : "closed" });
  }
  return out;
}

export default async function OnlineGiftStartPage({ searchParams }: { searchParams: Promise<{ notice?: string | string[] }> }) {
  if (!onlineGiftEnabled()) notFound();
  const t = await getTranslations("onlineGift");
  const locale = await getLocale();
  const { notice } = await searchParams;
  const noticeKey = notice === "busy" || notice === "closed" || notice === "error" ? notice : null;
  const chosen = await requestCurrency();
  const [price, gifts] = await Promise.all([getOnlineDisplayPrice(chosen.currency), ownGifts()]);
  const steps = t.raw("steps") as { title: string; body: string }[];
  const hasDraft = gifts.some((g) => g.status === "draft");

  return (
    <div className="og" data-testid="online-gift-start">
      <header className="og-head">
        <p className="og-kicker">{t("eyebrow")}</p>
        <h1 className="og-title">{t("title")}</h1>
        <p className="og-lead">{t("lead")}</p>
      </header>

      {noticeKey && (
        <p className="og-notice" role="status" data-testid="online-gift-notice">
          {t(`notice.${noticeKey}`)}
        </p>
      )}

      <ol className="og-steps">
        {steps.map((s) => (
          <li key={s.title} className="og-step">
            <h2>{s.title}</h2>
            <p>{s.body.replace("{themeCount}", String(SELECTABLE_THEMES.length))}</p>
          </li>
        ))}
      </ol>

      <form action={startOnlineGiftAction} className="og-start">
        {/* With an unpaid draft on this device, the main button continues it; "Start a new gift" below asks for a fresh one. */}
        <button type="submit" className="og-btn og-btn--primary" data-testid="online-gift-create">
          {hasDraft ? t("continueDraft") : t("start")}
          <ArrowRight size={16} weight="bold" aria-hidden />
        </button>
        {price && <p className="og-fine" data-testid="online-gift-price" data-currency={price.currency}>{t("priceNote", { price: formatMinorAmount(price.amountMinor, price.currency, locale) })}</p>}
        {enabledCurrencies().length > 1 && <CurrencySwitcher value={chosen.currency} source={chosen.source} options={enabledCurrencies()} className="og-currency" />}
        <p className="og-fine">{t("privacyNote")}</p>
      </form>

      {gifts.length > 0 && (
        <section className="og-yours" aria-labelledby="og-yours-title" data-testid="online-gift-yours">
          <h2 id="og-yours-title">{t("yoursTitle")}</h2>
          <ul>
            {gifts.map((g) => (
              <li key={g.token} data-testid="online-gift-yours-item" data-status={g.status}>
                <span>
                  <span className="og-yours__name">{t("eyebrow")} · {g.token.slice(-4)}</span>
                  <span className="og-yours__status">{t(g.status === "draft" ? "statusDraft" : g.status === "ready" ? "statusReady" : "statusClosed")}</span>
                </span>
                {g.status === "draft" && (
                  <a className="og-btn og-btn--outline og-btn--small" href={`/g/${g.token}`}>
                    {t("continueDraft")}
                  </a>
                )}
                {g.status === "ready" && (
                  <a className="og-btn og-btn--primary og-btn--small" href={`/gift/${g.token}`}>
                    {t("openDelivery")}
                  </a>
                )}
              </li>
            ))}
          </ul>
          {hasDraft && (
            <form action={startOnlineGiftAction} className="mt-4">
              <input type="hidden" name="fresh" value="1" />
              <button type="submit" className="og-btn og-btn--outline og-btn--small" data-testid="online-gift-create-new">
                {t("startNew")}
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}

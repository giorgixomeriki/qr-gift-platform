import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin, requireAdminPage } from "@/lib/auth/admin";
import { NotAdmin } from "@/components/admin/not-admin";
import { Badge, control, EmptyState, fieldLabel, PageHeader, Panel, Stat, StatGroup, table } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { formatMinorAmount } from "@/lib/format/money";
import { marketplaceOrdersEnabled } from "@/lib/marketplace/flag";
import { getMarketplaceSummary, listOrders } from "@/lib/marketplace/service";
import { recordMarketplaceOrderAction } from "@/lib/marketplace/actions";
import { statusTone } from "./status";

/**
 * Admin → Marketplace orders (migrations/0034). Off (404) unless
 * MARKETPLACE_ORDERS_ENABLED=1. Lists orders, per-currency totals (kept apart
 * from the GEL channel metrics) and the form to record a receipt. Reading the
 * page needs an admin; every change needs a real second factor (actions.ts).
 */
export const dynamic = "force-dynamic";

export default async function MarketplaceOrdersPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  if (!marketplaceOrdersEnabled()) notFound();
  const { user, isAdmin } = await requireAdminPage();
  const ta = await getTranslations("admin");
  if (!isAdmin) return <NotAdmin message={ta("notAdmin", { email: user.email ?? "" })} />;

  const t = await getTranslations("marketplace");
  const locale = await getLocale();
  const { error } = await searchParams;
  const { orders, summary } = await requireAdmin(async (tx) => ({
    orders: await listOrders(tx),
    summary: await getMarketplaceSummary(tx),
  }));
  const money = (minor: number, currency: string) => formatMinorAmount(minor, currency, locale);
  const errorKey = error && t.has(`errors.${error}`) ? error : error ? "failed" : null;

  return (
    <div className="flex flex-col gap-8" data-testid="admin-marketplace-page">
      <PageHeader title={t("title")} description={t("lead")} />
      {errorKey && <Notice tone="danger">{t(`errors.${errorKey}`)}</Notice>}

      <Panel title={t("summaryTitle")}>
        {summary.length === 0 ? (
          <p className="text-body-sm text-ink-3">{t("summaryNone")}</p>
        ) : (
          summary.map((s) => (
            <StatGroup key={s.currency} title={s.currency}>
              <Stat label={t("summaryOrders")} value={s.orders} hint={`${t("summaryOpen")}: ${s.open} · ${t("summaryCanceled")}: ${s.canceled}`} />
              <Stat label={t("summaryLive")} value={s.live} hint={`${t("summaryRefunded")}: ${s.refunded}`} />
              <Stat label={t("summaryGross")} value={money(s.gross, s.currency)} hint={`${t("summaryRefunds")}: ${money(s.refunds, s.currency)}`} tone="accent" />
              <Stat label={t("summaryMedian")} value={s.medianHours == null ? "—" : t("summaryHours", { h: s.medianHours.toFixed(1) })} />
            </StatGroup>
          ))
        )}
      </Panel>

      <Panel title={t("recordTitle")} testId="marketplace-record">
        <form action={recordMarketplaceOrderAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={fieldLabel}>
            {t("marketplace")}
            <select name="marketplace" className={control} defaultValue="ETSY">
              <option value="ETSY">Etsy</option>
            </select>
          </label>
          <label className={fieldLabel}>
            {t("receiptId")}
            <input name="externalOrderId" required inputMode="numeric" pattern="[0-9]{1,20}" autoComplete="off" className={control} data-testid="mp-receipt" />
          </label>
          <label className={fieldLabel}>
            {t("transactionId")}
            <input name="externalTransactionId" inputMode="numeric" pattern="[0-9]{1,20}" autoComplete="off" className={control} />
          </label>
          <label className={fieldLabel}>
            {t("listing")}
            <input name="listingRef" required maxLength={80} pattern="[A-Za-z0-9 ._/\-]{1,80}" placeholder="01-digital-love-letter" autoComplete="off" className={control} data-testid="mp-listing" />
          </label>
          <label className={fieldLabel}>
            {t("productKind")}
            <select name="productKind" className={control} defaultValue="STANDARD">
              <option value="STANDARD">{t("kindSTANDARD")}</option>
              <option value="CUSTOM">{t("kindCUSTOM")}</option>
            </select>
          </label>
          <div className="grid grid-cols-[6rem_1fr] gap-3">
            <label className={fieldLabel}>
              {t("currency")}
              <input name="currency" required defaultValue="USD" maxLength={3} pattern="[A-Za-z]{3}" className={control} />
            </label>
            <label className={fieldLabel}>
              {t("amount")}
              <input name="amount" required inputMode="decimal" pattern="[0-9]{1,6}(\.[0-9]{1,2})?" placeholder="12.99" title={t("amountHint")} className={control} data-testid="mp-amount" />
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Button type="submit" data-testid="mp-record">
              {t("record")}
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title={t("listTitle")} flush testId="marketplace-list">
        {orders.length === 0 ? (
          <EmptyState title={t("summaryNone")} />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead className={table.thead}>
                <tr>
                  <th className={table.th}>{t("colReceipt")}</th>
                  <th className={table.th}>{t("colListing")}</th>
                  <th className={table.th}>{t("colAmount")}</th>
                  <th className={table.th}>{t("colStatus")}</th>
                  <th className={table.th}>{t("colCreated")}</th>
                  <th className={table.th}>
                    <span className="sr-only">{t("open")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className={table.tr} data-testid="mp-row">
                    <td className={`${table.td} tabular-nums`}>
                      {o.marketplace} {o.externalOrderId}
                      {o.externalTransactionId ? ` / ${o.externalTransactionId}` : ""}
                    </td>
                    <td className={table.td}>{o.listingRef}</td>
                    <td className={`${table.td} tabular-nums`}>{money(o.grossAmountMinor, o.currency)}</td>
                    <td className={table.td}>
                      <Badge tone={statusTone(o.status)}>{t(`statuses.${o.status}`)}</Badge>
                      {o.refundSuspended && <span className="ml-2 text-caption text-danger">{t("suspended")}</span>}
                    </td>
                    <td className={`${table.td} whitespace-nowrap text-ink-3`}>{o.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className={table.td}>
                      <Link href={`/admin/marketplace/${o.id}`} className="font-medium text-ink underline underline-offset-2">
                        {t("open")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

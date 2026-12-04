import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin, requireAdminPage } from "@/lib/auth/admin";
import { NotAdmin } from "@/components/admin/not-admin";
import { Badge, control, fieldLabel, PageHeader, Panel } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { formatMinorAmount } from "@/lib/format/money";
import { EDIT_TOKEN_COOKIE_OPTIONS } from "@/lib/security/edit-token";
import { marketplaceChannelEnabled, marketplaceOrdersEnabled } from "@/lib/marketplace/flag";
import { MANUAL_PAYMENT_METHODS, PLATFORMS } from "@/lib/marketplace/platforms";
import { CLOSING_REASONS, getOrderHistory, getOrderView, MarketplaceError } from "@/lib/marketplace/service";
import {
  activateMarketplaceOrderAction,
  cancelMarketplaceOrderAction,
  fulfilledAction,
  openMarketplaceEditorAction,
  previewSentAction,
  recordMarketplaceFeeAction,
  recordMarketplaceRefundAction,
  reopenForChangesAction,
  verifyMarketplaceOrderAction,
} from "@/lib/marketplace/actions";
import { statusTone } from "../status";

/** One marketplace order (any channel, 0037): its facts, the next step, fee, delivery files, cancel/refund and the audit history. */
export const dynamic = "force-dynamic";

export default async function MarketplaceOrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string }> }) {
  if (!marketplaceOrdersEnabled()) notFound();
  const { user, isAdmin } = await requireAdminPage();
  const ta = await getTranslations("admin");
  if (!isAdmin) return <NotAdmin message={ta("notAdmin", { email: user.email ?? "" })} />;

  const { id } = await params;
  const { notice, error } = await searchParams;
  const t = await getTranslations("marketplace");
  const locale = await getLocale();

  let data;
  try {
    data = await requireAdmin(async (tx) => ({
      order: await getOrderView(tx, id),
      history: await getOrderHistory(tx, id),
    }));
  } catch (err) {
    if (err instanceof MarketplaceError && err.code === "not_found") notFound();
    throw err;
  }
  const { order: o, history } = data;
  const money = (minor: number) => formatMinorAmount(minor, o.currency, locale);
  const s = o.status;
  const open = s === "RECORDED" || s === "VERIFIED" || s === "IN_PROGRESS" || s === "PREVIEW_SENT";
  const live = s === "ACTIVATED" || s === "FULFILLED" || s === "PARTIALLY_REFUNDED";
  const noticeKey = notice && t.has(`notices.${notice}`) ? notice : null;
  const errorKey = error ? (t.has(`errors.${error}`) ? error : "failed") : null;
  const editDays = Math.round(EDIT_TOKEN_COOKIE_OPTIONS.maxAge / 86_400);
  const channelOn = marketplaceChannelEnabled(o.marketplace);
  const spec = PLATFORMS[o.marketplace];
  const closed = s === "CANCELED" || s === "REFUNDED";
  const bind = <A extends unknown[]>(fn: (id: string, ...rest: A) => Promise<never>) => fn.bind(null, o.id);

  return (
    <div className="flex flex-col gap-8" data-testid="admin-marketplace-order">
      <PageHeader
        eyebrow={
          <Link href="/admin/marketplace" className="underline underline-offset-2">
            {t("back")}
          </Link>
        }
        title={t("detailTitle", {
          receipt: `${t(`channels.${o.marketplace}`)} ${o.externalOrderId}`,
        })}
        actions={
          <>
            <Badge tone={statusTone(s)}>{t(`statuses.${s}`)}</Badge>
            {o.refundSuspended && <Badge tone="danger">{t("suspended")}</Badge>}
          </>
        }
      />
      {noticeKey && <Notice tone="success">{t(`notices.${noticeKey}`)}</Notice>}
      {errorKey && <Notice tone="danger">{t(`errors.${errorKey}`)}</Notice>}
      {!channelOn && !closed && <Notice tone="warning">{t("channelOff")}</Notice>}

      <Panel title={t("facts")}>
        <dl className="grid gap-x-8 gap-y-3 text-body-sm sm:grid-cols-2">
          <Fact label={t("receiptId")} value={`${o.externalOrderId}${o.externalTransactionId ? ` / ${o.externalTransactionId}` : ""}`} />
          <Fact label={t("listing")} value={`${o.listingRef} · ${t(`kind${o.productKind}`)}`} />
          <Fact label={t("marketplace")} value={t(`channels.${o.marketplace}`)} />
          <Fact label={t("amount")} value={money(o.grossAmountMinor)} />
          <Fact label={t("feeTitle")} value={o.marketplaceFeeMinor === null ? t("feeNotRecorded") : money(o.marketplaceFeeMinor)} />
          <Fact label={t("net")} value={money(o.grossAmountMinor - o.refundedAmountMinor - (o.marketplaceFeeMinor ?? 0))} />
          <Fact label={t("verifiedBy")} value={o.verifiedAt ? o.verifiedAt.toISOString().slice(0, 16).replace("T", " ") + " UTC" : t("notVerified")} />
          <Fact label={t("greeting")} value={o.greetingStatus ?? t("noGreeting")} />
          {o.refundedAmountMinor > 0 && <Fact label={t("refunded")} value={money(o.refundedAmountMinor)} />}
        </dl>
      </Panel>

      {s === "RECORDED" && channelOn && (
        <Panel title={t("verifyTitle")} description={t("verifyBody")} testId="mp-verify">
          <form action={bind(verifyMarketplaceOrderAction)} className="flex flex-col gap-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={fieldLabel}>
                {t("checkedIn")}
                <select name="checkedIn" required className={control} defaultValue={spec.checkedIn[0]} data-testid="mp-checked-in">
                  {spec.checkedIn.map((c) => (
                    <option key={c} value={c}>
                      {t(`checkedInOptions.${c}`)}
                    </option>
                  ))}
                </select>
              </label>
              {o.marketplace === "MANUAL" && (
                <label className={fieldLabel}>
                  {t("paymentMethod")}
                  <select name="paymentMethod" required className={control} defaultValue="" data-testid="mp-payment-method">
                    <option value="" disabled>
                      —
                    </option>
                    {MANUAL_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {t(`paymentMethods.${m}`)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {o.marketplace === "MANUAL" && <p className="text-caption text-ink-3">{t("manualNote")}</p>}
            <Check name="attestPaid" label={t("attestPaid")} />
            <Check name="attestAmount" label={t("attestAmount")} />
            <div>
              <Button type="submit">{t("verify")}</Button>
            </div>
          </form>
        </Panel>
      )}

      {(s === "VERIFIED" || s === "IN_PROGRESS") && channelOn && (
        <Panel title={t("editorTitle")} description={t("editorBody", { days: editDays })} testId="mp-editor">
          <form action={bind(openMarketplaceEditorAction)}>
            <Button type="submit">{o.greetingId ? t("continueEditor") : t("openEditor")}</Button>
          </form>
        </Panel>
      )}

      {(s === "IN_PROGRESS" || s === "PREVIEW_SENT") && o.greetingId && (
        <Panel title={t("previewTitle")} description={t("previewBody")} testId="mp-preview">
          <div className="flex flex-wrap gap-3">
            {s === "IN_PROGRESS" ? (
              <form action={bind(previewSentAction)}>
                <Button type="submit" variant="secondary">
                  {t("previewSent")}
                </Button>
              </form>
            ) : (
              <form action={bind(reopenForChangesAction)}>
                <Button type="submit" variant="secondary">
                  {t("reopen")}
                </Button>
              </form>
            )}
          </div>
        </Panel>
      )}

      {(s === "IN_PROGRESS" || s === "PREVIEW_SENT") && o.greetingId && channelOn && (
        <Panel title={t("activateTitle")} description={t("activateBody")} testId="mp-activate">
          <form action={bind(activateMarketplaceOrderAction)} className="flex flex-col gap-3">
            <Check name="confirmActivate" label={t("confirmActivate")} />
            <div>
              <Button type="submit">{t("activate")}</Button>
            </div>
          </form>
        </Panel>
      )}

      {live && o.qrCodeId && (
        <Panel title={t("deliverTitle")} description={t("deliverBody")} testId="mp-deliver">
          <div className="flex flex-wrap gap-3">
            <DownloadLink href={`/api/qr/${o.qrCodeId}?format=png`} label={t("qrPng")} />
            <DownloadLink href={`/api/qr/${o.qrCodeId}`} label={t("qrSvg")} />
            <DownloadLink href={`/api/admin/marketplace/${o.id}/card?locale=en`} label={t("cardEn")} />
            <DownloadLink href={`/api/admin/marketplace/${o.id}/card?locale=ka`} label={t("cardKa")} />
          </div>
          {s === "ACTIVATED" && (
            <form action={bind(fulfilledAction)} className="mt-4">
              <Button type="submit" variant="secondary">
                {t("fulfilled")}
              </Button>
            </form>
          )}
        </Panel>
      )}

      {o.marketplaceFeeMinor === null && !closed && (
        <Panel title={t("feeTitle")} description={t("feeBody")} testId="mp-fee-panel">
          <form action={bind(recordMarketplaceFeeAction)} className="flex flex-wrap items-end gap-3">
            <label className={fieldLabel}>
              {t("fee")} ({o.currency})
              <input name="fee" required inputMode="decimal" pattern="[0-9]{1,6}(\.[0-9]{1,2})?" placeholder="3.00" className={control} data-testid="mp-fee-input" />
            </label>
            <Button type="submit" variant="secondary">
              {t("recordFee")}
            </Button>
          </form>
        </Panel>
      )}

      {(open || live) && (
        <Panel title={t("closeTitle")} testId="mp-close">
          <div className="grid gap-6 md:grid-cols-2">
            {open && (
              <form action={bind(cancelMarketplaceOrderAction)} className="flex flex-col gap-3">
                <p className="text-body-sm text-ink-2">{t("cancelBody")}</p>
                <Reasons label={t("reason")} options={["BUYER_CANCELED", "NOT_PAID", "DUPLICATE", "SELLER_CANCELED"]} t={t} />
                <div>
                  <Button type="submit" variant="danger">
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            )}
            {s !== "RECORDED" && (
              <form action={bind(recordMarketplaceRefundAction)} className="flex flex-col gap-3">
                <p className="text-body-sm text-ink-2">{t("refundBody")}</p>
                <label className={fieldLabel}>
                  {t("refundAmount")} ({o.currency})
                  <input
                    name="amount"
                    required
                    inputMode="decimal"
                    pattern="[0-9]{1,6}(\.[0-9]{1,2})?"
                    defaultValue={((o.grossAmountMinor - o.refundedAmountMinor) / 100).toFixed(2)}
                    className={control}
                  />
                </label>
                <Reasons label={t("reason")} options={["MARKETPLACE_REFUND", "CHARGEBACK", "GOODWILL", "BUYER_CANCELED"]} t={t} />
                <div>
                  <Button type="submit" variant="danger">
                    {t("recordRefund")}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Panel>
      )}

      <Panel title={t("historyTitle")} testId="mp-history">
        {history.length === 0 ? (
          <p className="text-body-sm text-ink-3">{t("historyEmpty")}</p>
        ) : (
          <ol className="flex flex-col gap-2 text-body-sm">
            {history.map((h, i) => (
              <li key={i} className="flex flex-wrap gap-x-3">
                <span className="tabular-nums text-ink-3">{h.createdAt.toISOString().slice(0, 19).replace("T", " ")}</span>
                <span className="font-medium">{h.action}</span>
                {Object.keys(h.metadata as object).length > 0 && <span className="text-ink-3">{JSON.stringify(h.metadata)}</span>}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-ink">{value}</dd>
    </div>
  );
}

function Check({ name, label }: { name: string; label: string }) {
  return (
    <label className="flex items-start gap-2.5 text-body-sm text-ink">
      <input type="checkbox" name={name} required className="mt-0.5 size-4" />
      {label}
    </label>
  );
}

function Reasons({ label, options, t }: { label: string; options: (typeof CLOSING_REASONS)[number][]; t: (k: string) => string }) {
  return (
    <label className={fieldLabel}>
      {label}
      <select name="reason" required className={control} defaultValue="">
        <option value="" disabled>
          —
        </option>
        {options.map((r) => (
          <option key={r} value={r}>
            {t(`reasons.${r}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

function DownloadLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="inline-flex h-10 items-center rounded-md bg-surface px-4 text-body-sm font-medium text-ink shadow-xs ring-1 ring-line-strong hover:ring-ink-3" download>
      {label}
    </a>
  );
}

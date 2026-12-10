import "server-only";
import { and, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { withAdminContext } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { env } from "@/lib/env";
import { logServerError } from "@/lib/log";
import { money, sendOpsAlert, type OpsSeverity } from "@/lib/ops/telegram";
import { multicurrencyEnabled } from "@/lib/currency/server";

/**
 * Lightweight daily financial report (docs/ops/PAYMENT_MONITORING.md §4).
 * Read-only aggregate over orders, payments, refunds and the partner ledger,
 * in Tbilisi calendar days (BOG's limits are per Georgian day/month). Counts
 * and sums only — no customer data — so it may go to the ops Telegram chat.
 *
 * Sent at most once per Tbilisi day (audit row PAYMENT_DAILY_REPORT keyed by
 * the date), by the first reconciliation run in PAYMENT_DAILY_REPORT_UTC_HOUR.
 * The same SQL is available for manual use in scripts/ops/daily-finance-report.sql.
 */
const AUDIT_ACTION = "PAYMENT_DAILY_REPORT";
const LIMIT_ACTION = "PAYMENT_LIMIT_WARNING";
const WARN_AT = 0.8;

export type DailyFinanceFigures = {
  reportDate: string; // the Tbilisi day reported on (yesterday)
  paidCount: number;
  paidMinor: number;
  maxPaymentMinor: number;
  failedCount: number;
  stalePendingCount: number;
  refundsRequested: number;
  refundsCompletedCount: number;
  refundsCompletedMinor: number;
  commissionEarnedMinor: number;
  commissionReversedMinor: number;
  todaySoFarMinor: number;
  monthToDateMinor: number;
  allTimePaidCount: number;
  allTimePaidMinor: number;
  invPaidWithoutCharge: number;
  invCommissionMismatch: number;
  invSplitMismatch: number;
  invOverRefunded: number;
  nonGelPaid: number;
  /**
   * USD / EUR (online gifts, migrations/0042), each in its own currency and
   * never added to the GEL figures above: { USD: minor, EUR: minor }.
   */
  otherPaidYesterday?: Record<string, number>;
  otherPaidMonthToDate?: Record<string, number>;
  otherRefundsYesterday?: Record<string, number>;
  otherAllTimePaid?: Record<string, number>;
};

const n = (v: unknown) => Number(v ?? 0);
/** jsonb {currency: minor} → plain numbers (a string from the driver is parsed). */
function amounts(v: unknown): Record<string, number> {
  const obj = typeof v === "string" ? (JSON.parse(v) as Record<string, unknown>) : ((v ?? {}) as Record<string, unknown>);
  return Object.fromEntries(Object.entries(obj).map(([k, x]) => [k, Number(x ?? 0)]));
}
/** "$4.99 · €9.98" — each currency on its own, never summed. Empty string when none. */
function perCurrency(m: Record<string, number> | undefined): string {
  return Object.entries(m ?? {})
    .filter(([, v]) => v !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([c, v]) => money(v, c))
    .join(" · ");
}

export async function readDailyFinanceFigures(adminUserId: string): Promise<DailyFinanceFigures> {
  return withAdminContext(adminUserId, async (tx) => {
    const rows = (await tx.execute(sql`
      with b as (
        select (date_trunc('day', now() at time zone 'Asia/Tbilisi') - interval '1 day') at time zone 'Asia/Tbilisi' as y0,
               date_trunc('day', now() at time zone 'Asia/Tbilisi') at time zone 'Asia/Tbilisi' as t0,
               date_trunc('month', now() at time zone 'Asia/Tbilisi') at time zone 'Asia/Tbilisi' as m0
      ),
      bog as (select p.* from payments p where p.provider = 'BOG')
      select
        to_char((select y0 from b) at time zone 'Asia/Tbilisi', 'YYYY-MM-DD') as report_date,
        (select count(*) from bog, b where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= y0 and confirmed_at < t0) as paid_count,
        (select coalesce(sum(amount_minor),0) from bog, b where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= y0 and confirmed_at < t0 and currency = 'GEL') as paid_minor,
        (select coalesce(max(amount_minor),0) from bog, b where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= y0 and confirmed_at < t0 and currency = 'GEL') as max_payment_minor,
        (select count(*) from bog, b where status = 'FAILED' and created_at >= y0 and created_at < t0) as failed_count,
        (select count(*) from bog where status = 'PENDING' and created_at < now() - interval '30 minutes') as stale_pending_count,
        (select count(*) from payment_refunds r, b where r.requested_at >= y0 and r.requested_at < t0) as refunds_requested,
        (select count(*) from payment_refunds r, b where r.status = 'COMPLETED' and r.resolved_at >= y0 and r.resolved_at < t0) as refunds_completed_count,
        (select coalesce(sum(amount_minor),0) from payment_refunds r, b where r.status = 'COMPLETED' and r.resolved_at >= y0 and r.resolved_at < t0 and r.currency = 'GEL') as refunds_completed_minor,
        (select coalesce(sum(amount_minor),0) from partner_ledger_entries l, b where l.type = 'COMMISSION_EARNED' and l.created_at >= y0 and l.created_at < t0) as commission_earned_minor,
        (select coalesce(-sum(amount_minor),0) from partner_ledger_entries l, b where l.type = 'COMMISSION_REVERSAL' and l.created_at >= y0 and l.created_at < t0) as commission_reversed_minor,
        (select coalesce(sum(amount_minor),0) from bog, b where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= t0 and currency = 'GEL') as today_so_far_minor,
        (select coalesce(sum(amount_minor),0) from bog, b where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= m0 and currency = 'GEL') as month_to_date_minor,
        (select count(*) from orders where status = 'PAID') as all_time_paid_count,
        (select coalesce(sum(gross_amount_minor),0) from orders where status = 'PAID' and currency = 'GEL') as all_time_paid_minor,
        (select count(*) from orders o where o.status = 'PAID'
            and not exists (select 1 from payments p where p.order_id = o.id and p.status = 'SUCCEEDED')) as inv_paid_without_charge,
        (select count(*) from orders o where o.status = 'PAID'
            and o.partner_commission_minor <> coalesce((select sum(l.amount_minor) from partner_ledger_entries l
                                                         where l.order_id = o.id and l.type in ('COMMISSION_EARNED','COMMISSION_REVERSAL')), 0)) as inv_commission_mismatch,
        (select count(*) from orders o where o.gross_amount_minor <> o.partner_commission_minor + o.platform_share_minor) as inv_split_mismatch,
        (select count(*) from payments p where p.amount_minor < coalesce((select sum(r.amount_minor) from payment_refunds r
                                                                          where r.payment_id = p.id and r.status = 'COMPLETED'), 0)) as inv_over_refunded,
        (select count(*) from bog where status in ('SUCCEEDED','REFUNDED') and currency <> 'GEL') as non_gel_paid,
        (select coalesce(jsonb_object_agg(currency, s), '{}') from (select currency, sum(amount_minor) s from bog, b
            where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= y0 and confirmed_at < t0 and currency <> 'GEL' group by currency) x) as other_paid_yesterday,
        (select coalesce(jsonb_object_agg(currency, s), '{}') from (select currency, sum(amount_minor) s from bog, b
            where status in ('SUCCEEDED','REFUNDED') and confirmed_at >= m0 and currency <> 'GEL' group by currency) x) as other_paid_month,
        (select coalesce(jsonb_object_agg(currency, s), '{}') from (select r.currency, sum(r.amount_minor) s from payment_refunds r, b
            where r.status = 'COMPLETED' and r.resolved_at >= y0 and r.resolved_at < t0 and r.currency <> 'GEL' group by r.currency) x) as other_refunds_yesterday,
        (select coalesce(jsonb_object_agg(currency, s), '{}') from (select currency, sum(gross_amount_minor) s from orders
            where status = 'PAID' and currency <> 'GEL' group by currency) x) as other_all_time_paid
    `)) as unknown as Record<string, unknown>[];
    const r = rows[0];
    if (!r) throw new Error("daily report query returned no row");
    return {
      reportDate: String(r.report_date),
      paidCount: n(r.paid_count),
      paidMinor: n(r.paid_minor),
      maxPaymentMinor: n(r.max_payment_minor),
      failedCount: n(r.failed_count),
      stalePendingCount: n(r.stale_pending_count),
      refundsRequested: n(r.refunds_requested),
      refundsCompletedCount: n(r.refunds_completed_count),
      refundsCompletedMinor: n(r.refunds_completed_minor),
      commissionEarnedMinor: n(r.commission_earned_minor),
      commissionReversedMinor: n(r.commission_reversed_minor),
      todaySoFarMinor: n(r.today_so_far_minor),
      monthToDateMinor: n(r.month_to_date_minor),
      allTimePaidCount: n(r.all_time_paid_count),
      allTimePaidMinor: n(r.all_time_paid_minor),
      invPaidWithoutCharge: n(r.inv_paid_without_charge),
      invCommissionMismatch: n(r.inv_commission_mismatch),
      invSplitMismatch: n(r.inv_split_mismatch),
      invOverRefunded: n(r.inv_over_refunded),
      nonGelPaid: n(r.non_gel_paid),
      otherPaidYesterday: amounts(r.other_paid_yesterday),
      otherPaidMonthToDate: amounts(r.other_paid_month),
      otherRefundsYesterday: amounts(r.other_refunds_yesterday),
      otherAllTimePaid: amounts(r.other_all_time_paid),
    };
  });
}

export type DailyLimits = { dailyMinor: number; monthlyMinor: number; transactionMinor: number };

/** Pure: figures → severity + message lines. Exported for tests. */
export function buildDailyReport(
  f: DailyFinanceFigures,
  limits: DailyLimits,
  openAnomalies: number,
  /** True once USD/EUR online gifts are released (MULTICURRENCY_ENABLED=1): non-GEL payments are then expected. */
  multicurrency = false,
): { severity: OpsSeverity; lines: string[] } {
  const invariants = f.invPaidWithoutCharge + f.invCommissionMismatch + f.invSplitMismatch + f.invOverRefunded;
  const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
  const limitWarnings = [
    f.paidMinor >= limits.dailyMinor * WARN_AT ? `yesterday used ${pct(f.paidMinor, limits.dailyMinor)} of the daily BOG limit` : "",
    f.todaySoFarMinor >= limits.dailyMinor * WARN_AT ? `daily BOG limit ${pct(f.todaySoFarMinor, limits.dailyMinor)} used` : "",
    // Domestic and international are separate 5,000 buckets at BOG; the receipt does not say which, so the combined total is compared with one bucket (conservative).
    f.monthToDateMinor >= limits.monthlyMinor * WARN_AT ? `monthly BOG limit ${pct(f.monthToDateMinor, limits.monthlyMinor)} used (combined, conservative)` : "",
    f.maxPaymentMinor > limits.transactionMinor ? `a payment above the per-transaction limit (${money(f.maxPaymentMinor)})` : "",
    f.nonGelPaid > 0 && !multicurrency ? `${f.nonGelPaid} non-GEL payment(s): multi-currency is not released` : "",
  ].filter(Boolean);
  const severity: OpsSeverity = invariants > 0 ? "critical" : limitWarnings.length > 0 || openAnomalies > 0 || f.stalePendingCount > 0 ? "warning" : "info";
  const lines = [
    `Day ${f.reportDate} (Tbilisi)`,
    `Paid: ${f.paidCount} · ${money(f.paidMinor)} · largest ${money(f.maxPaymentMinor)}`,
    `Failed attempts: ${f.failedCount} · open >30 min now: ${f.stalePendingCount}`,
    `Refunds: ${f.refundsRequested} requested · ${f.refundsCompletedCount} completed (${money(f.refundsCompletedMinor)})`,
    `Commission: +${money(f.commissionEarnedMinor)} earned · −${money(f.commissionReversedMinor)} reversed`,
    `BOG usage: today ${money(f.todaySoFarMinor)} / ${money(limits.dailyMinor)} · month ${money(f.monthToDateMinor)} / ${money(limits.monthlyMinor)} per bucket`,
    `All time: ${f.allTimePaidCount} PAID orders · ${money(f.allTimePaidMinor)}${perCurrency(f.otherAllTimePaid) ? ` + ${perCurrency(f.otherAllTimePaid)}` : ""}`,
    ...(perCurrency(f.otherPaidYesterday) || perCurrency(f.otherPaidMonthToDate) || perCurrency(f.otherRefundsYesterday)
      ? [
          `Other currencies (not converted, not in the GEL figures): paid ${perCurrency(f.otherPaidYesterday) || "0"} · month ${perCurrency(f.otherPaidMonthToDate) || "0"} · refunds ${perCurrency(f.otherRefundsYesterday) || "0"}`,
          "ℹ️ USD/EUR count toward BOG's international bucket at BOG's own rate; the GEL limit figures above exclude them.",
        ]
      : []),
    invariants === 0
      ? "Invariants: all OK"
      : `‼️ Invariants: paid-without-charge ${f.invPaidWithoutCharge}, commission ${f.invCommissionMismatch}, split ${f.invSplitMismatch}, over-refunded ${f.invOverRefunded}`,
    `Open reconciliation anomalies: ${openAnomalies}`,
    ...limitWarnings.map((w) => `⚠️ ${w}`),
    // What this report cannot know (docs/ops/PAYMENT_MONITORING.md §4.1):
    "ℹ️ Limits are estimates: domestic vs international not separable (BOG receipt has no issuer country); refunds still count; BOG's own day/month boundary unconfirmed.",
  ];
  return { severity, lines };
}

/**
 * Called by the reconciliation cron after its run. Sends today's report once,
 * in the configured hour. Never throws.
 */
export async function maybeSendDailyReport(adminUserId: string, openAnomalies: number, now: Date = new Date()): Promise<boolean> {
  if (now.getUTCHours() !== env.PAYMENT_DAILY_REPORT_UTC_HOUR) return false;
  try {
    const figures = await readDailyFinanceFigures(adminUserId);
    const already = await withAdminContext(adminUserId, async (tx) => {
      const [row] = await tx
        .select({ id: auditLogs.id })
        .from(auditLogs)
        .where(and(eq(auditLogs.action, AUDIT_ACTION), eq(auditLogs.targetId, figures.reportDate)))
        .limit(1);
      return !!row;
    });
    if (already) return false;
    const { severity, lines } = buildDailyReport(
      figures,
      { dailyMinor: env.BOG_LIMIT_DAILY_MINOR, monthlyMinor: env.BOG_LIMIT_MONTHLY_MINOR, transactionMinor: env.BOG_LIMIT_TRANSACTION_MINOR },
      openAnomalies,
      multicurrencyEnabled(),
    );
    const sent = await sendOpsAlert(severity, "Daily financial report", lines);
    // Recorded even when Telegram is not configured: the report then lives in the log only, once a day.
    await withAdminContext(adminUserId, (tx) =>
      recordAuditLog(tx, {
        actorType: "SYSTEM",
        action: AUDIT_ACTION,
        targetType: "payment_reconciliation",
        targetId: figures.reportDate,
        metadata: { severity, sent, ...figures },
      }),
    );
    return sent;
  } catch (err) {
    logServerError("paymentDailyReport", err);
    return false;
  }
}

/** Pure: which limit thresholds are crossed right now. Keys are stable per Tbilisi day/month for de-duplication. */
export function crossedLimits(
  usage: { day: string; month: string; todayMinor: number; monthMinor: number },
  limits: Pick<DailyLimits, "dailyMinor" | "monthlyMinor">,
): { key: string; line: string }[] {
  const out: { key: string; line: string }[] = [];
  for (const level of [1, WARN_AT]) {
    if (usage.todayMinor >= limits.dailyMinor * level) {
      out.push({ key: `day:${usage.day}:${level}`, line: `today ${money(usage.todayMinor)} = ${Math.round((usage.todayMinor / limits.dailyMinor) * 100)}% of the ${money(limits.dailyMinor)} daily limit` });
      break;
    }
  }
  for (const level of [1, WARN_AT]) {
    if (usage.monthMinor >= limits.monthlyMinor * level) {
      out.push({
        key: `month:${usage.month}:${level}`,
        line: `month ${money(usage.monthMinor)} = ${Math.round((usage.monthMinor / limits.monthlyMinor) * 100)}% of one ${money(limits.monthlyMinor)} bucket (domestic + international combined; conservative)`,
      });
      break;
    }
  }
  return out;
}

/**
 * Hourly (every reconciliation run): warns once per threshold (80 %, 100 %) per
 * Tbilisi day / month when BOG limit usage crosses it. One small query. Never throws.
 */
export async function maybeSendLimitWarning(adminUserId: string): Promise<boolean> {
  try {
    const crossed = await withAdminContext(adminUserId, async (tx) => {
      const rows = (await tx.execute(sql`
        with b as (
          select date_trunc('day', now() at time zone 'Asia/Tbilisi') at time zone 'Asia/Tbilisi' as t0,
                 date_trunc('month', now() at time zone 'Asia/Tbilisi') at time zone 'Asia/Tbilisi' as m0
        )
        select to_char(now() at time zone 'Asia/Tbilisi', 'YYYY-MM-DD') as day,
               to_char(now() at time zone 'Asia/Tbilisi', 'YYYY-MM') as month,
               (select coalesce(sum(amount_minor),0) from payments, b where provider = 'BOG' and currency = 'GEL'
                   and status in ('SUCCEEDED','REFUNDED') and confirmed_at >= t0) as today_minor,
               (select coalesce(sum(amount_minor),0) from payments, b where provider = 'BOG' and currency = 'GEL'
                   and status in ('SUCCEEDED','REFUNDED') and confirmed_at >= m0) as month_minor
      `)) as unknown as Record<string, unknown>[];
      const r = rows[0];
      if (!r) return [];
      const all = crossedLimits(
        { day: String(r.day), month: String(r.month), todayMinor: n(r.today_minor), monthMinor: n(r.month_minor) },
        { dailyMinor: env.BOG_LIMIT_DAILY_MINOR, monthlyMinor: env.BOG_LIMIT_MONTHLY_MINOR },
      );
      const fresh: typeof all = [];
      for (const c of all) {
        const [seen] = await tx
          .select({ id: auditLogs.id })
          .from(auditLogs)
          .where(and(eq(auditLogs.action, LIMIT_ACTION), eq(auditLogs.targetId, c.key)))
          .limit(1);
        if (!seen) fresh.push(c);
      }
      return fresh;
    });
    if (crossed.length === 0) return false;
    const sent = await sendOpsAlert("warning", "BOG limit usage", [
      ...crossed.map((c) => c.line),
      "Over a limit, BOG declines further card payments until the next day/month. Ask BOG early if this keeps happening.",
    ]);
    await withAdminContext(adminUserId, async (tx) => {
      for (const c of crossed) {
        await recordAuditLog(tx, { actorType: "SYSTEM", action: LIMIT_ACTION, targetType: "payment_reconciliation", targetId: c.key, metadata: { sent } });
      }
    });
    return sent;
  } catch (err) {
    logServerError("paymentLimitWarning", err);
    return false;
  }
}

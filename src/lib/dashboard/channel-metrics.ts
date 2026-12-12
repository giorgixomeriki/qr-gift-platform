import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db/client";

/**
 * Sales by acquisition channel (migrations/0033) for the admin dashboard:
 * printed partner cards vs direct online gifts, side by side and never
 * mixed into one another's figures. Read-only, from the authoritative rows:
 *
 *   qrGenerated   qr_codes of the channel
 *   drafts        qr_codes in DRAFT (a greeting started, not paid)
 *   activations   qr_codes ACTIVE (only a verified payment sets this)
 *   paidOrders    orders that were paid (paid_at set: PAID, PARTIALLY_REFUNDED, REFUNDED)
 *   grossMinor    their gross amounts (the order's own snapshot)
 *   refundsMinor  COMPLETED payment_refunds of those orders (a capture that was never
 *                 a sale — REFUND_REQUIRED, duplicate charge — is neither revenue nor a refund here)
 *   netMinor      gross − refunds
 *   commissionMinor  partner_ledger_entries COMMISSION_EARNED + COMMISSION_REVERSAL of
 *                 those orders (the partner ledger is the authority; 0 for online by CHECK)
 *   platformMinor netMinor − commissionMinor
 *
 * Money columns are GEL only (o.currency = 'GEL'): different currencies are
 * never summed. Online sales in USD / EUR (migrations/0042) are reported by
 * getSalesByCurrency below, one row per channel and currency, unconverted.
 * Runs inside the caller's admin transaction.
 */
export type ChannelKey = "PHYSICAL_PARTNER" | "DIRECT_ONLINE";
export type ChannelMetrics = {
  qrGenerated: number;
  drafts: number;
  activations: number;
  paidOrders: number;
  grossMinor: number;
  refundsMinor: number;
  netMinor: number;
  commissionMinor: number;
  platformMinor: number;
};

const EMPTY: ChannelMetrics = { qrGenerated: 0, drafts: 0, activations: 0, paidOrders: 0, grossMinor: 0, refundsMinor: 0, netMinor: 0, commissionMinor: 0, platformMinor: 0 };
const CHANNELS: ChannelKey[] = ["PHYSICAL_PARTNER", "DIRECT_ONLINE"];

export async function getChannelMetrics(tx: Tx): Promise<Record<ChannelKey, ChannelMetrics>> {
  const qrRows = (await tx.execute(sql`
    select channel::text as channel,
           count(*)::int as generated,
           count(*) filter (where status = 'DRAFT')::int as drafts,
           count(*) filter (where status = 'ACTIVE')::int as activations
      from qr_codes where deleted_at is null group by channel`)) as unknown as { channel: ChannelKey; generated: number; drafts: number; activations: number }[];

  const moneyRows = (await tx.execute(sql`
    select q.channel::text as channel,
           count(*)::int as paid_orders,
           coalesce(sum(o.gross_amount_minor), 0)::bigint as gross,
           coalesce(sum((select coalesce(sum(r.amount_minor), 0) from payment_refunds r where r.order_id = o.id and r.status = 'COMPLETED')), 0)::bigint as refunds,
           coalesce(sum((select coalesce(sum(l.amount_minor), 0) from partner_ledger_entries l
                           where l.order_id = o.id and l.type in ('COMMISSION_EARNED', 'COMMISSION_REVERSAL'))), 0)::bigint as commission
      from orders o join qr_codes q on q.id = o.qr_code_id
     where o.paid_at is not null and o.currency = 'GEL'
     group by q.channel`)) as unknown as { channel: ChannelKey; paid_orders: number; gross: string | number; refunds: string | number; commission: string | number }[];

  const out = Object.fromEntries(CHANNELS.map((c) => [c, { ...EMPTY }])) as Record<ChannelKey, ChannelMetrics>;
  for (const r of qrRows) {
    const m = out[r.channel];
    if (!m) continue;
    m.qrGenerated = r.generated;
    m.drafts = r.drafts;
    m.activations = r.activations;
  }
  for (const r of moneyRows) {
    const m = out[r.channel];
    if (!m) continue;
    m.paidOrders = r.paid_orders;
    m.grossMinor = Number(r.gross);
    m.refundsMinor = Number(r.refunds);
    m.commissionMinor = Number(r.commission);
    m.netMinor = m.grossMinor - m.refundsMinor;
    m.platformMinor = m.netMinor - m.commissionMinor;
  }
  return out;
}

export type CurrencySales = {
  channel: ChannelKey;
  currency: string;
  paidOrders: number;
  grossMinor: number;
  refundsMinor: number;
  netMinor: number;
};

/**
 * Paid sales per channel AND currency, each in its own currency (no
 * conversion, no cross-currency totals). Same definitions as above.
 */
export async function getSalesByCurrency(tx: Tx): Promise<CurrencySales[]> {
  const rows = (await tx.execute(sql`
    select q.channel::text as channel,
           o.currency,
           count(*)::int as paid_orders,
           coalesce(sum(o.gross_amount_minor), 0)::bigint as gross,
           coalesce(sum((select coalesce(sum(r.amount_minor), 0) from payment_refunds r where r.order_id = o.id and r.status = 'COMPLETED')), 0)::bigint as refunds
      from orders o join qr_codes q on q.id = o.qr_code_id
     where o.paid_at is not null
     group by q.channel, o.currency
     order by q.channel, o.currency`)) as unknown as { channel: ChannelKey; currency: string; paid_orders: number; gross: string | number; refunds: string | number }[];
  return rows.map((r) => ({
    channel: r.channel,
    currency: r.currency,
    paidOrders: r.paid_orders,
    grossMinor: Number(r.gross),
    refundsMinor: Number(r.refunds),
    netMinor: Number(r.gross) - Number(r.refunds),
  }));
}

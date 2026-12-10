-- Daily financial report (read-only). Same query as src/lib/payments/daily-report.ts.
-- Usage: . ~/.qrapp-review/ops-env.sh
--        PGOPTIONS='-c default_transaction_read_only=on' psql "$MIGRATIONS_DATABASE_URL" -X -x -f scripts/ops/daily-finance-report.sql
-- Tbilisi calendar days. "report_date" = yesterday; today_so_far / month_to_date = BOG limit usage (GEL).
-- Every inv_* must be 0. stale_pending_count > 0 = a payment open > 30 min (reconcile settles it).
begin read only;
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
        -- USD / EUR (online gifts, 0042): own currency each, never added to the GEL figures.
        (select coalesce(jsonb_object_agg(currency, s), '{}') from (select currency, sum(gross_amount_minor) s from orders
            where status = 'PAID' and currency <> 'GEL' group by currency) x) as other_all_time_paid;
rollback;

-- =============================================================================
-- Multicurrency online gift prices (docs/payments/MULTICURRENCY.md).
--
-- Approved pricing (owner, 2026-12-10):
--   * Physical partner QR cards: GEL only, unchanged (10.00 GEL, 30 % partner
--     commission). Nothing here changes a GEL row or a physical card.
--   * Direct online gifts (house partner, migrations/0033): GEL 10.00 (the
--     existing platform default row), USD 4.99, EUR 4.99.
--
-- What this migration does, and nothing else:
--
--   1. prices.currency and orders.currency may only be GEL, USD or EUR.
--   2. "One active price" becomes one active price PER CURRENCY: the two
--      partial unique indexes from 0018 gain the currency column. Existing GEL
--      rows keep exactly the same uniqueness among themselves.
--   3. A non-GEL price row may exist only for the direct-online house partner
--      (never a platform default, never a physical partner).
--   4. A non-GEL order is accepted only for a DIRECT_ONLINE QR. A physical
--      card's order is always GEL, whatever the application asks for.
--   5. Inserts the two house-partner rows: USD 499, EUR 499 for
--      PREMIUM_GREETING.
--
-- Backward compatible: every existing price, order, payment, refund and
-- ledger row is GEL and stays valid; no existing value changes. Rollback:
-- docs/payments/rollback-0042.sql (refuses once a non-GEL order exists).
-- =============================================================================

alter table prices add constraint prices_currency_supported check (currency in ('GEL', 'USD', 'EUR'));
--> statement-breakpoint
alter table orders add constraint orders_currency_supported check (currency in ('GEL', 'USD', 'EUR'));
--> statement-breakpoint

drop index if exists prices_one_active_default_per_product;
--> statement-breakpoint
create unique index prices_one_active_default_per_product
  on prices (product_id, currency) where active and partner_id is null;
--> statement-breakpoint
drop index if exists prices_one_active_per_partner_product;
--> statement-breakpoint
create unique index prices_one_active_per_partner_product
  on prices (product_id, partner_id, currency) where active and partner_id is not null;
--> statement-breakpoint

-- 3. Non-GEL prices belong to the house partner only.
create or replace function enforce_price_currency_scope() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.currency <> 'GEL' and (
       new.partner_id is null
       or not exists (select 1 from partners p where p.id = new.partner_id and p.is_direct_online)
     ) then
    raise exception 'prices: % is allowed only for the direct online channel', new.currency
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
revoke execute on function enforce_price_currency_scope() from public;
--> statement-breakpoint
create trigger trg_prices_currency_scope
  before insert on prices
  for each row execute function enforce_price_currency_scope();
--> statement-breakpoint

-- 4. Physical cards are always charged in GEL.
create or replace function enforce_order_currency_channel() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.currency <> 'GEL' and not exists (
       select 1 from qr_codes q where q.id = new.qr_code_id and q.channel = 'DIRECT_ONLINE'
     ) then
    raise exception 'orders: a physical card is charged in GEL only (got %)', new.currency
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
revoke execute on function enforce_order_currency_channel() from public;
--> statement-breakpoint
create trigger trg_orders_currency_channel
  before insert on orders
  for each row execute function enforce_order_currency_channel();
--> statement-breakpoint

-- 5. Approved online prices. Idempotent: skipped if an active row exists.
insert into prices (product_id, partner_id, currency, amount_minor, active)
select pr.id, p.id, c.currency, c.amount_minor, true
  from products pr
  cross join partners p
  cross join (values ('USD', 499), ('EUR', 499)) as c(currency, amount_minor)
 where pr.key = 'PREMIUM_GREETING'
   and p.is_direct_online
   and not exists (
     select 1 from prices x
      where x.product_id = pr.id and x.partner_id = p.id and x.currency = c.currency and x.active
   );

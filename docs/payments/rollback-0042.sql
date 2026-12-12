-- Rollback of migrations/0042_multicurrency_online_prices.sql.
-- Run as the migrations role, AFTER redeploying code that predates 0042
-- (or with MULTICURRENCY_ENABLED unset: the 0042 code then only creates GEL orders).
-- Refuses once any non-GEL order exists: those orders, payments and refunds
-- are real financial history and their prices rows must stay referenced.
begin;
do $$
begin
  if exists (select 1 from orders where currency <> 'GEL') then
    raise exception 'rollback-0042 refused: non-GEL orders exist (keep 0042; switch MULTICURRENCY_ENABLED off instead)';
  end if;
end $$;

drop trigger if exists trg_orders_currency_channel on orders;
drop function if exists enforce_order_currency_channel();
drop trigger if exists trg_prices_currency_scope on prices;
drop function if exists enforce_price_currency_scope();

delete from prices where currency <> 'GEL';

drop index if exists prices_one_active_default_per_product;
create unique index prices_one_active_default_per_product on prices (product_id) where active and partner_id is null;
drop index if exists prices_one_active_per_partner_product;
create unique index prices_one_active_per_partner_product on prices (product_id, partner_id) where active and partner_id is not null;

alter table orders drop constraint if exists orders_currency_supported;
alter table prices drop constraint if exists prices_currency_supported;

delete from drizzle.__drizzle_migrations where created_at = 1796803200000;
commit;

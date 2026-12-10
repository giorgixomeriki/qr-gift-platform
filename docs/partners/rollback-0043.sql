-- Rollback for 0043_central_stock_operational. Run as the migrations role, then
-- delete the 0043 row from drizzle.__drizzle_migrations (created_at 1796889600000).
-- WARNING: puts central stock back to SUSPENDED, so every printed central-stock
-- card shows "unavailable" again. It refuses while a central-stock card has a
-- greeting or an order: those customers' cards would be blocked mid-purchase.
begin;
do $$ begin
  if exists (select 1 from qr_codes q join partners p on p.id = q.partner_id
              where p.is_central_stock and (q.status <> 'AVAILABLE'
                 or exists (select 1 from greetings g where g.qr_code_id = q.id)
                 or exists (select 1 from orders o where o.qr_code_id = q.id))) then
    raise exception 'rollback-0043 refused: central-stock cards are in use';
  end if;
end $$;
drop trigger if exists trg_partners_central_stock_permanent on partners;
drop function if exists enforce_central_stock_permanent();
alter table partners drop constraint partners_central_stock_operational;
update partners set status = 'SUSPENDED', updated_at = now() where is_central_stock;
alter table partners add constraint partners_central_stock_dormant
  check (not is_central_stock or (status = 'SUSPENDED' and commission_rate_bps = 0));
delete from drizzle.__drizzle_migrations where created_at = 1796889600000;
commit;

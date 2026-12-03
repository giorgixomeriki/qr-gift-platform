-- Rollback for migrations/0034_marketplace_orders.sql (run as the migrations role).
-- Only safe while no MARKETPLACE QR exists (check first):
--   select count(*) from qr_codes where channel::text = 'MARKETPLACE';  -- must be 0
-- The enum value 'MARKETPLACE' stays (PostgreSQL cannot drop an enum value); unused, it is harmless.
begin;
drop trigger if exists trg_orders_not_marketplace on orders;
drop function if exists enforce_order_not_marketplace();
drop function if exists app_activate_marketplace_order(uuid);
drop function if exists app_create_marketplace_qr(uuid, text);
-- Refund Model C back to 0029.
create or replace function app_greeting_refund_suspended(p_greeting_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from orders o where o.greeting_id = p_greeting_id and o.status = 'REFUNDED')
     and not exists (select 1 from orders o where o.greeting_id = p_greeting_id and o.status = 'PAID')
$$;
drop table if exists marketplace_orders;
drop function if exists enforce_marketplace_order();
drop type if exists marketplace_order_status;
-- Channel integrity back to 0033.
create or replace function enforce_qr_channel() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_online boolean;
  v_batch_channel qr_channel;
begin
  if tg_op = 'UPDATE' and new.channel is distinct from old.channel then
    raise exception '%.% channel is immutable', tg_table_name, old.id using errcode = 'check_violation';
  end if;
  if tg_table_name = 'qr_batches' then
    select p.is_direct_online into v_online from partners p where p.id = new.partner_id;
    if coalesce(v_online, false) <> (new.channel = 'DIRECT_ONLINE') then
      raise exception 'qr_batches channel % does not match partner %', new.channel, new.partner_id
        using errcode = 'check_violation';
    end if;
  else
    select b.channel into v_batch_channel from qr_batches b where b.id = new.batch_id;
    if v_batch_channel is distinct from new.channel then
      raise exception 'qr_codes channel % does not match its batch %', new.channel, new.batch_id
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
delete from drizzle.__drizzle_migrations where created_at = 1796112000000;
commit;

-- 0035 (revoke delete from app_runtime) needs no rollback of its own; if 0034
-- is rolled back the table, and with it the grant, is gone. To undo 0035 alone:
--   grant delete on marketplace_orders to app_runtime;
--   delete from drizzle.__drizzle_migrations where created_at = 1796198400000;

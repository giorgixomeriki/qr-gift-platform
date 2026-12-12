-- Rollback for migrations/0037_multi_marketplace.sql (run as the migrations role).
-- Returns marketplace_orders to its 0034/0035 shape (Etsy only, no fee column).
-- Only possible while every row is an Etsy row without a fee and with 0034
-- evidence keys; the guard below refuses otherwise (nothing is deleted:
-- decide what to do with those rows first, they are financial records).
-- Production has had 0 marketplace rows since 0034 (feature off).
-- App side: redeploy the commit before this branch (marketplace code then
-- knows ETSY only). 0036 (legal versioning) is NOT touched.
begin;
do $$
begin
  if exists (
    select 1 from marketplace_orders
     where marketplace <> 'ETSY'
        or marketplace_fee_minor is not null
        or verification_method not in ('ADMIN_MANUAL', 'ETSY_API')
        or (verification_evidence - array['receipt_paid', 'receipt_status', 'amount_matches', 'checked_in']) <> '{}'::jsonb
  ) then
    raise exception 'rollback-0037 refused: non-Etsy rows, fees or 0037 evidence exist; resolve them first';
  end if;
end $$;
drop index if exists marketplace_orders_marketplace_idx;
drop index if exists marketplace_orders_external_unique;
create unique index marketplace_orders_external_unique
  on marketplace_orders (marketplace, external_order_id, coalesce(external_transaction_id, ''));
alter table marketplace_orders drop constraint marketplace_orders_external_ref_format;
alter table marketplace_orders drop constraint marketplace_orders_fee_range;
alter table marketplace_orders drop column marketplace_fee_minor;
alter table marketplace_orders drop constraint marketplace_orders_marketplace_check;
alter table marketplace_orders add constraint marketplace_orders_marketplace_check check (marketplace in ('ETSY'));
alter table marketplace_orders add constraint marketplace_orders_external_order_id_check check (external_order_id ~ '^[0-9]{1,20}$');
alter table marketplace_orders add constraint marketplace_orders_external_transaction_id_check check (external_transaction_id ~ '^[0-9]{1,20}$');
alter table marketplace_orders drop constraint marketplace_orders_verification_method_check;
alter table marketplace_orders add constraint marketplace_orders_verification_method_check check (verification_method in ('ADMIN_MANUAL', 'ETSY_API'));
alter table marketplace_orders drop constraint marketplace_orders_verified_complete;
alter table marketplace_orders add constraint marketplace_orders_verified_complete check (
  (verified_at is null and verified_by is null and verification_method is null)
  or (verified_at is not null and verification_method is not null and (verified_by is not null or verification_method = 'ETSY_API'))
);
alter table marketplace_orders drop constraint marketplace_orders_verification_evidence_check;
alter table marketplace_orders add constraint marketplace_orders_verification_evidence_check check (
  jsonb_typeof(verification_evidence) = 'object'
  and (verification_evidence - array['receipt_paid', 'receipt_status', 'amount_matches', 'checked_in']) = '{}'::jsonb
);
-- The 0034 integrity trigger, verbatim.
create or replace function enforce_marketplace_order() returns trigger
language plpgsql as $$
declare
  v_runtime boolean := current_user = 'app_runtime';
  v_actor uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_ok boolean;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'RECORDED' or new.verified_at is not null or new.qr_code_id is not null or new.refunded_amount_minor <> 0 then
      raise exception 'a marketplace order starts RECORDED, unverified and without a QR' using errcode = 'check_violation';
    end if;
    if v_runtime and new.created_by is distinct from v_actor then
      raise exception 'marketplace_orders.created_by must be the acting admin' using errcode = 'insufficient_privilege';
    end if;
    return new;
  end if;

  if new.marketplace is distinct from old.marketplace
     or new.external_order_id is distinct from old.external_order_id
     or new.external_transaction_id is distinct from old.external_transaction_id
     or new.product_kind is distinct from old.product_kind
     or new.currency is distinct from old.currency
     or new.gross_amount_minor is distinct from old.gross_amount_minor
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'marketplace_orders.% receipt reference and amount are immutable', old.id using errcode = 'check_violation';
  end if;
  if old.qr_code_id is not null and new.qr_code_id is distinct from old.qr_code_id then
    raise exception 'marketplace_orders.% QR link is immutable', old.id using errcode = 'check_violation';
  end if;
  if old.verified_at is not null and (new.verified_at is distinct from old.verified_at or new.verified_by is distinct from old.verified_by
     or new.verification_method is distinct from old.verification_method or new.verification_evidence is distinct from old.verification_evidence) then
    raise exception 'marketplace_orders.% verification is immutable', old.id using errcode = 'check_violation';
  end if;
  if new.refunded_amount_minor < old.refunded_amount_minor then
    raise exception 'marketplace_orders.% refunded amount cannot decrease', old.id using errcode = 'check_violation';
  end if;

  -- The QR link and ACTIVATED only come from the SECURITY DEFINER functions.
  if v_runtime and (new.qr_code_id is distinct from old.qr_code_id or (new.status = 'ACTIVATED' and old.status <> 'ACTIVATED')
                    or (new.status = 'IN_PROGRESS' and old.status = 'VERIFIED')) then
    raise exception 'marketplace_orders.% can be given a QR or activated only through its admin functions', old.id
      using errcode = 'insufficient_privilege';
  end if;

  if new.status is distinct from old.status then
    v_ok := case old.status
      when 'RECORDED' then new.status in ('VERIFIED', 'CANCELED')
      when 'VERIFIED' then new.status in ('IN_PROGRESS', 'CANCELED', 'REFUNDED')
      when 'IN_PROGRESS' then new.status in ('PREVIEW_SENT', 'ACTIVATED', 'CANCELED', 'REFUNDED')
      when 'PREVIEW_SENT' then new.status in ('IN_PROGRESS', 'ACTIVATED', 'CANCELED', 'REFUNDED')
      when 'ACTIVATED' then new.status in ('FULFILLED', 'REFUNDED', 'PARTIALLY_REFUNDED')
      when 'FULFILLED' then new.status in ('REFUNDED', 'PARTIALLY_REFUNDED')
      when 'PARTIALLY_REFUNDED' then new.status in ('REFUNDED')
      else false
    end;
    if not v_ok then
      raise exception 'marketplace_orders.% cannot move from % to %', old.id, old.status, new.status using errcode = 'check_violation';
    end if;
  elsif old.status in ('CANCELED', 'REFUNDED') and new is distinct from old then
    raise exception 'marketplace_orders.% is closed (%)', old.id, old.status using errcode = 'check_violation';
  end if;

  if new.status = 'VERIFIED' and old.status = 'RECORDED' then
    if new.verified_at is null then
      raise exception 'VERIFIED needs who verified it, how and when' using errcode = 'check_violation';
    end if;
    if v_runtime and (new.verification_method <> 'ADMIN_MANUAL' or new.verified_by is distinct from v_actor) then
      raise exception 'an admin verifies only as themselves, by manual check' using errcode = 'insufficient_privilege';
    end if;
  end if;
  if new.status in ('IN_PROGRESS', 'PREVIEW_SENT', 'ACTIVATED', 'FULFILLED') and new.verified_at is null then
    raise exception 'marketplace_orders.% is not verified', old.id using errcode = 'check_violation';
  end if;

  if new.status = 'REFUNDED' and new.refunded_amount_minor <> new.gross_amount_minor then
    raise exception 'REFUNDED means the full amount was refunded' using errcode = 'check_violation';
  end if;
  if new.status = 'PARTIALLY_REFUNDED' and not (new.refunded_amount_minor > 0 and new.refunded_amount_minor < new.gross_amount_minor) then
    raise exception 'PARTIALLY_REFUNDED needs an amount between 0 and the full price' using errcode = 'check_violation';
  end if;
  if new.status not in ('REFUNDED', 'PARTIALLY_REFUNDED') and new.refunded_amount_minor <> old.refunded_amount_minor then
    raise exception 'a refund amount is recorded only with a refund status' using errcode = 'check_violation';
  end if;
  if new.status in ('CANCELED', 'REFUNDED', 'PARTIALLY_REFUNDED') and new.closing_reason is null then
    raise exception 'a cancel or refund needs a reason' using errcode = 'check_violation';
  end if;

  new.updated_at := now();
  return new;
end;
$$;
revoke all on function enforce_marketplace_order() from public, anon, authenticated, service_role;
delete from drizzle.__drizzle_migrations where created_at = 1796371200000;
commit;

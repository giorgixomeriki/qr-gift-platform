-- =============================================================================
-- 0037: one Marketplace Admin for several independent sales channels.
-- docs/international/marketplaces/MULTI_MARKETPLACE_ADMIN.md (owner request
-- 2026-12-04). 0036 is legal versioning; this must be applied AFTER it
-- (journal `when` is later, so drizzle applies them in order).
--
-- Widens 0034 (Etsy only) to ETSY, FIVERR, GUMROAD, PAYHIP and MANUAL
-- (an order paid outside any marketplace and outside BOG, recorded by hand).
-- Everything 0034 guarantees stays: admin-only RLS, the status machine, QR and
-- activation only through the two SECURITY DEFINER functions, no bank order for
-- a MARKETPLACE QR (trg_orders_not_marketplace), Refund Model C.
--
--   * Order-id format per marketplace, in the database (the app checks the same).
--   * Duplicate receipts refused case-insensitively (an id pasted in another
--     case is still the same purchase).
--   * marketplace_fee_minor: what the marketplace kept, recorded once (at
--     recording or later), never above the gross, never edited afterwards.
--   * Verification evidence: allowed keys AND allowed values only, still no
--     personal data. MANUAL orders must say how they were paid.
--   * Webhook verification methods are RESERVED, not usable: app_runtime can
--     still verify only as ADMIN_MANUAL (0034 trigger rule, kept). Using them
--     needs a future reviewed SECURITY DEFINER function.
--
-- marketplace_orders is empty in production (feature off since 0034); the
-- statements are written to work with existing Etsy rows anyway.
-- Rollback: docs/international/rollback-0037.sql.
-- =============================================================================

alter table marketplace_orders drop constraint marketplace_orders_marketplace_check;
--> statement-breakpoint
alter table marketplace_orders add constraint marketplace_orders_marketplace_check
  check (marketplace in ('ETSY', 'FIVERR', 'GUMROAD', 'PAYHIP', 'MANUAL'));
--> statement-breakpoint

-- Per-marketplace order references. Only Etsy has a second (transaction) id.
alter table marketplace_orders drop constraint marketplace_orders_external_order_id_check;
--> statement-breakpoint
alter table marketplace_orders drop constraint marketplace_orders_external_transaction_id_check;
--> statement-breakpoint
alter table marketplace_orders add constraint marketplace_orders_external_ref_format check (
  case marketplace
    when 'ETSY' then external_order_id ~ '^[0-9]{1,20}$'
                     and (external_transaction_id is null or external_transaction_id ~ '^[0-9]{1,20}$')
    when 'FIVERR' then external_order_id ~ '^FO[A-Z0-9]{6,24}$' and external_transaction_id is null
    when 'GUMROAD' then external_order_id ~ '^[A-Za-z0-9_-]{6,40}={0,2}$' and external_transaction_id is null
    when 'PAYHIP' then external_order_id ~ '^[A-Za-z0-9_-]{4,40}$' and external_transaction_id is null
    when 'MANUAL' then external_order_id ~ '^MAN-[A-Z0-9][A-Z0-9-]{2,27}$' and external_transaction_id is null
    else false
  end
);
--> statement-breakpoint

drop index marketplace_orders_external_unique;
--> statement-breakpoint
create unique index marketplace_orders_external_unique
  on marketplace_orders (marketplace, lower(external_order_id), lower(coalesce(external_transaction_id, '')));
--> statement-breakpoint
create index marketplace_orders_marketplace_idx on marketplace_orders (marketplace, created_at desc);
--> statement-breakpoint

-- Fees kept by the marketplace (minor units, the order's currency).
alter table marketplace_orders add column marketplace_fee_minor integer;
--> statement-breakpoint
alter table marketplace_orders add constraint marketplace_orders_fee_range
  check (marketplace_fee_minor is null or (marketplace_fee_minor >= 0 and marketplace_fee_minor <= gross_amount_minor));
--> statement-breakpoint

-- Verification methods: manual today; API/webhook methods reserved per marketplace.
alter table marketplace_orders drop constraint marketplace_orders_verification_method_check;
--> statement-breakpoint
alter table marketplace_orders add constraint marketplace_orders_verification_method_check check (
  verification_method is null
  or verification_method = 'ADMIN_MANUAL'
  or (marketplace = 'ETSY' and verification_method = 'ETSY_API')
  or (marketplace = 'GUMROAD' and verification_method = 'GUMROAD_PING')
  or (marketplace = 'PAYHIP' and verification_method = 'PAYHIP_WEBHOOK')
);
--> statement-breakpoint
alter table marketplace_orders drop constraint marketplace_orders_verified_complete;
--> statement-breakpoint
alter table marketplace_orders add constraint marketplace_orders_verified_complete check (
  (verified_at is null and verified_by is null and verification_method is null)
  or (verified_at is not null and verification_method is not null and (verified_by is not null or verification_method <> 'ADMIN_MANUAL'))
);
--> statement-breakpoint

-- Evidence: known keys, known values. Never names, e-mails, addresses or messages.
alter table marketplace_orders drop constraint marketplace_orders_verification_evidence_check;
--> statement-breakpoint
alter table marketplace_orders add constraint marketplace_orders_verification_evidence_check check (
  jsonb_typeof(verification_evidence) = 'object'
  and (verification_evidence - array['receipt_paid', 'receipt_status', 'amount_matches', 'currency_matches', 'fee_checked', 'checked_in', 'payment_method']) = '{}'::jsonb
  and coalesce(jsonb_typeof(verification_evidence -> 'receipt_paid'), 'boolean') = 'boolean'
  and coalesce(jsonb_typeof(verification_evidence -> 'amount_matches'), 'boolean') = 'boolean'
  and coalesce(jsonb_typeof(verification_evidence -> 'currency_matches'), 'boolean') = 'boolean'
  and coalesce(jsonb_typeof(verification_evidence -> 'fee_checked'), 'boolean') = 'boolean'
  and coalesce(verification_evidence ->> 'receipt_status', 'PAID') ~ '^[A-Za-z_ ]{1,32}$'
  and coalesce(verification_evidence ->> 'checked_in', 'SELLER_PANEL') in ('SELLER_PANEL', 'MARKETPLACE_EMAIL', 'BANK_STATEMENT', 'PAYMENT_PROVIDER', 'WEBHOOK')
  and coalesce(verification_evidence ->> 'payment_method', 'MARKETPLACE') in ('MARKETPLACE', 'BANK_TRANSFER', 'PAYMENT_LINK', 'CASH', 'OTHER')
);
--> statement-breakpoint

-- 0034's integrity trigger, extended: fee set once, MANUAL needs a payment
-- method, a marketplace order never claims a non-marketplace payment.
create or replace function enforce_marketplace_order() returns trigger
language plpgsql as $$
declare
  v_runtime boolean := current_user = 'app_runtime';
  v_actor uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_ok boolean;
  v_pm text;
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
  if old.marketplace_fee_minor is not null and new.marketplace_fee_minor is distinct from old.marketplace_fee_minor then
    raise exception 'marketplace_orders.% fee is recorded once and is immutable', old.id using errcode = 'check_violation';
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
    v_pm := new.verification_evidence ->> 'payment_method';
    if new.marketplace = 'MANUAL' and (v_pm is null or v_pm = 'MARKETPLACE') then
      raise exception 'a manual order is verified with how it was paid' using errcode = 'check_violation';
    end if;
    if new.marketplace <> 'MANUAL' and v_pm is not null and v_pm <> 'MARKETPLACE' then
      raise exception 'a marketplace order is paid on the marketplace' using errcode = 'check_violation';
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
--> statement-breakpoint
revoke all on function enforce_marketplace_order() from public, anon, authenticated, service_role;

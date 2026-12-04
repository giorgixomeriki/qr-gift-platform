-- =============================================================================
-- External marketplace orders (Etsy first): a greeting sold and paid on a
-- marketplace, prepared by QR STARR and activated from the admin panel.
-- docs/international/MARKETPLACE_ARCHITECTURE.md, owner approval 2026-12-03.
-- Disabled in the app unless MARKETPLACE_ORDERS_ENABLED=1.
--
-- Independent of BOG by design. A marketplace sale creates NO orders row and
-- NO payments row: those tables are the bank's money (checkout, webhook,
-- reconciliation, anomaly scans, partner ledger, GEL reporting), and the
-- marketplace collected this money, in its own currency, on its own platform.
-- Instead:
--
--   * qr_channel += MARKETPLACE. Marketplace QRs belong to the house row
--     (partners.is_direct_online, 0033): no partner is ever credited, and
--     channel-metrics.ts (PHYSICAL_PARTNER / DIRECT_ONLINE) never counts them.
--   * marketplace_orders: one row per marketplace receipt (+ transaction),
--     UNIQUE, so the same purchase can never be fulfilled twice. No buyer
--     name, e-mail, address or message is stored here — only the receipt
--     reference, amount, status and who verified it.
--   * Status flow, enforced by trigger (not only by the app):
--       RECORDED -> VERIFIED -> IN_PROGRESS <-> PREVIEW_SENT -> ACTIVATED -> FULFILLED
--       CANCELED (before activation) · REFUNDED · PARTIALLY_REFUNDED
--     VERIFIED needs the verifying admin, method and time. IN_PROGRESS (a QR is
--     minted) and ACTIVATED can be set ONLY inside the two SECURITY DEFINER
--     functions below, never by a plain UPDATE from the app role.
--   * app_create_marketplace_qr(order, token): admin, VERIFIED order -> one
--     MARKETPLACE QR (AVAILABLE) linked to it. The admin then prepares the
--     greeting through the ordinary sender flow (/g/{token}).
--   * app_activate_marketplace_order(order): admin, verified order with a
--     DRAFT greeting that has its message -> greeting + QR ACTIVE. Idempotent.
--   * Refund Model C (0029) is extended, not replaced: a greeting is also
--     refund-suspended when its marketplace order is REFUNDED. Physical and
--     online greetings have no marketplace order, so for them nothing changes.
--   * orders refuses a MARKETPLACE QR: a marketplace greeting can never be
--     sent through the bank checkout (no double charge, no fake payment).
--
-- Additive: no existing row changes; the enum value and functions are new or
-- widened only for MARKETPLACE. Rollback: docs/international/rollback-0034.sql.
--
-- Note: an enum value added here cannot be USED by DDL in the same
-- transaction, so every reference to 'MARKETPLACE' below is plpgsql (resolved
-- at run time) or a text comparison.
-- =============================================================================

alter type qr_channel add value if not exists 'MARKETPLACE';
--> statement-breakpoint

-- 0033's channel integrity, widened: the house row owns every non-physical
-- channel (DIRECT_ONLINE and MARKETPLACE), and only those.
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
    if coalesce(v_online, false) <> (new.channel::text in ('DIRECT_ONLINE', 'MARKETPLACE')) then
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
--> statement-breakpoint

create type marketplace_order_status as enum (
  'RECORDED', 'VERIFIED', 'IN_PROGRESS', 'PREVIEW_SENT', 'ACTIVATED', 'FULFILLED', 'CANCELED', 'REFUNDED', 'PARTIALLY_REFUNDED'
);
--> statement-breakpoint

create table marketplace_orders (
  id uuid primary key default gen_random_uuid(),
  marketplace text not null check (marketplace in ('ETSY')),
  -- Etsy receipt_id / transaction_id: digits only (never free text).
  external_order_id text not null check (external_order_id ~ '^[0-9]{1,20}$'),
  external_transaction_id text check (external_transaction_id ~ '^[0-9]{1,20}$'),
  listing_ref text not null check (listing_ref ~ '^[A-Za-z0-9 ._/-]{1,80}$'),
  product_kind text not null check (product_kind in ('STANDARD', 'CUSTOM')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- What the buyer paid for the item, copied from the marketplace receipt.
  gross_amount_minor integer not null check (gross_amount_minor > 0 and gross_amount_minor <= 10000000),
  status marketplace_order_status not null default 'RECORDED',
  verification_method text check (verification_method in ('ADMIN_MANUAL', 'ETSY_API')),
  verified_by uuid,
  verified_at timestamptz,
  -- Allowed keys only (no personal data): what was checked on the receipt.
  verification_evidence jsonb not null default '{}'::jsonb
    check (jsonb_typeof(verification_evidence) = 'object'
           and (verification_evidence - array['receipt_paid', 'receipt_status', 'amount_matches', 'checked_in']) = '{}'::jsonb),
  qr_code_id uuid unique references qr_codes(id) on delete restrict,
  refunded_amount_minor integer not null default 0 check (refunded_amount_minor >= 0),
  closing_reason text check (closing_reason in ('BUYER_CANCELED', 'NOT_PAID', 'DUPLICATE', 'SELLER_CANCELED', 'MARKETPLACE_REFUND', 'CHARGEBACK', 'GOODWILL')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  activated_at timestamptz,
  fulfilled_at timestamptz,
  closed_at timestamptz,
  constraint marketplace_orders_refund_le_gross check (refunded_amount_minor <= gross_amount_minor),
  constraint marketplace_orders_verified_complete check (
    (verified_at is null and verified_by is null and verification_method is null)
    or (verified_at is not null and verification_method is not null and (verified_by is not null or verification_method = 'ETSY_API'))
  )
);
--> statement-breakpoint
-- One fulfilment per marketplace purchase (receipt, or receipt + transaction line).
create unique index marketplace_orders_external_unique
  on marketplace_orders (marketplace, external_order_id, coalesce(external_transaction_id, ''));
--> statement-breakpoint
create index marketplace_orders_status_idx on marketplace_orders (status, created_at desc);
--> statement-breakpoint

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
--> statement-breakpoint
create trigger trg_marketplace_orders_integrity
  before insert or update on marketplace_orders
  for each row execute function enforce_marketplace_order();
--> statement-breakpoint

-- Admin only (the app also requires MFA + the feature flag). No delete: closed
-- orders stay as the record.
alter table marketplace_orders enable row level security;
--> statement-breakpoint
create policy marketplace_orders_admin_select on marketplace_orders for select to app_runtime using (app_is_admin());
--> statement-breakpoint
create policy marketplace_orders_admin_insert on marketplace_orders for insert to app_runtime with check (app_is_admin());
--> statement-breakpoint
create policy marketplace_orders_admin_update on marketplace_orders for update to app_runtime using (app_is_admin()) with check (app_is_admin());
--> statement-breakpoint
revoke all on marketplace_orders from anon, authenticated, service_role;
--> statement-breakpoint
grant select, insert, update on marketplace_orders to app_runtime;
--> statement-breakpoint

-- A marketplace greeting is never sent through the bank checkout.
create or replace function enforce_order_not_marketplace() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from qr_codes q where q.id = new.qr_code_id and q.channel::text = 'MARKETPLACE') then
    raise exception 'QR % was sold on a marketplace; it has no checkout', new.qr_code_id using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
create trigger trg_orders_not_marketplace
  before insert on orders
  for each row execute function enforce_order_not_marketplace();
--> statement-breakpoint

create or replace function app_create_marketplace_qr(p_order_id uuid, p_public_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_order marketplace_orders%rowtype;
  v_partner uuid;
  v_batch uuid;
  v_qr uuid;
  v_actor uuid := nullif(current_setting('app.user_id', true), '')::uuid;
begin
  if not app_is_admin() then
    raise exception 'admin only' using errcode = 'insufficient_privilege';
  end if;
  if p_public_token is null or p_public_token !~ '^[A-Za-z0-9_-]{24,64}$' then
    raise exception 'marketplace_qr_bad_token' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_order from marketplace_orders where id = p_order_id for update;
  if not found then
    raise exception 'marketplace_order_not_found' using errcode = 'no_data_found';
  end if;
  if v_order.qr_code_id is not null then
    return v_order.qr_code_id; -- idempotent: one order, one QR
  end if;
  if v_order.status <> 'VERIFIED' then
    raise exception 'marketplace_order_not_verified' using errcode = 'object_not_in_prerequisite_state';
  end if;
  select p.id into v_partner from partners p where p.is_direct_online and p.status = 'ACTIVE';
  if v_partner is null then
    raise exception 'marketplace_channel_closed' using errcode = 'object_not_in_prerequisite_state';
  end if;

  insert into qr_batches (partner_id, label, quantity, channel)
  values (v_partner, 'marketplace ' || lower(v_order.marketplace) || ' ' || to_char(now() at time zone 'Asia/Tbilisi', 'YYYY-MM-DD'), 1, 'MARKETPLACE')
  returning id into v_batch;
  insert into qr_codes (public_token, batch_id, partner_id, status, channel)
  values (p_public_token, v_batch, v_partner, 'AVAILABLE', 'MARKETPLACE')
  returning id into v_qr;

  update marketplace_orders set qr_code_id = v_qr, status = 'IN_PROGRESS' where id = p_order_id;
  insert into audit_logs (actor_type, actor_id, action, target_type, target_id, metadata)
  values ('ADMIN', v_actor, 'MARKETPLACE_QR_CREATED', 'marketplace_order', p_order_id::text, jsonb_build_object('qrCodeId', v_qr));
  return v_qr;
end;
$$;
--> statement-breakpoint

create or replace function app_activate_marketplace_order(p_order_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_order marketplace_orders%rowtype;
  v_qr qr_codes%rowtype;
  v_greeting greetings%rowtype;
  v_actor uuid := nullif(current_setting('app.user_id', true), '')::uuid;
begin
  if not app_is_admin() then
    raise exception 'admin only' using errcode = 'insufficient_privilege';
  end if;
  select * into v_order from marketplace_orders where id = p_order_id for update;
  if not found then
    raise exception 'marketplace_order_not_found' using errcode = 'no_data_found';
  end if;
  if v_order.status in ('ACTIVATED', 'FULFILLED') then
    return false; -- already done
  end if;
  if v_order.status not in ('IN_PROGRESS', 'PREVIEW_SENT') or v_order.verified_at is null or v_order.qr_code_id is null then
    raise exception 'marketplace_order_not_ready' using errcode = 'object_not_in_prerequisite_state';
  end if;

  select * into v_qr from qr_codes where id = v_order.qr_code_id for update;
  if v_qr.channel::text <> 'MARKETPLACE' or v_qr.status <> 'DRAFT' then
    raise exception 'marketplace_qr_not_draft' using errcode = 'object_not_in_prerequisite_state';
  end if;
  select * into v_greeting from greetings where qr_code_id = v_qr.id for update;
  if not found or v_greeting.status <> 'DRAFT' then
    raise exception 'marketplace_greeting_not_draft' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if not exists (select 1 from greeting_content c where c.greeting_id = v_greeting.id and c.type = 'text' and length(btrim(coalesce(c.text_value, ''))) > 0) then
    raise exception 'marketplace_greeting_has_no_message' using errcode = 'object_not_in_prerequisite_state';
  end if;

  -- Greeting first: the QR activation invariant needs an ACTIVE greeting.
  update greetings set status = 'ACTIVE', activated_at = now() where id = v_greeting.id;
  update qr_codes set status = 'ACTIVE', activated_at = now() where id = v_qr.id;
  update marketplace_orders set status = 'ACTIVATED', activated_at = now() where id = p_order_id;
  insert into audit_logs (actor_type, actor_id, action, target_type, target_id, metadata)
  values ('ADMIN', v_actor, 'MARKETPLACE_ORDER_ACTIVATED', 'marketplace_order', p_order_id::text,
          jsonb_build_object('greetingId', v_greeting.id, 'qrCodeId', v_qr.id));
  return true;
end;
$$;
--> statement-breakpoint

-- Refund Model C (0029), widened: a REFUNDED marketplace order suspends its
-- greeting exactly like a REFUNDED bank order. Unchanged for every greeting
-- without a marketplace order.
create or replace function app_greeting_refund_suspended(p_greeting_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select (
    exists (select 1 from orders o where o.greeting_id = p_greeting_id and o.status = 'REFUNDED')
    and not exists (select 1 from orders o where o.greeting_id = p_greeting_id and o.status = 'PAID')
  ) or exists (
    select 1 from marketplace_orders m join greetings g on g.qr_code_id = m.qr_code_id
     where g.id = p_greeting_id and m.status = 'REFUNDED'
  )
$$;
--> statement-breakpoint

revoke all on function app_create_marketplace_qr(uuid, text) from public, anon, authenticated, service_role;
--> statement-breakpoint
revoke all on function app_activate_marketplace_order(uuid) from public, anon, authenticated, service_role;
--> statement-breakpoint
grant execute on function app_create_marketplace_qr(uuid, text) to app_runtime;
--> statement-breakpoint
grant execute on function app_activate_marketplace_order(uuid) to app_runtime;
--> statement-breakpoint
revoke all on function enforce_marketplace_order() from public, anon, authenticated, service_role;
--> statement-breakpoint
revoke all on function enforce_order_not_marketplace() from public, anon, authenticated, service_role;

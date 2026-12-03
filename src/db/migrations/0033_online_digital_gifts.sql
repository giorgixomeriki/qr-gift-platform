-- =============================================================================
-- Direct online digital gifts: a customer creates and buys a greeting on the
-- website without holding a physical card. The gift still gets an ordinary
-- QR identity (qr_codes row, /g/{public_token}) so every existing path is
-- reused unchanged: the start/claim flow, the edit-token cookie, drafts,
-- checkout, consent, BOG payment, webhook + reconciliation activation,
-- Refund Model C, Scheduled Reveal and the recipient renderer.
--
-- What this migration adds, and nothing else:
--
--   * qr_channel: how a QR was acquired. PHYSICAL_PARTNER (every existing row
--     and every printed card) or DIRECT_ONLINE (minted on demand for one
--     online purchase). An enum on purpose: a future marketplace channel is
--     one ALTER TYPE ... ADD VALUE, not a redesign.
--   * qr_batches.channel / qr_codes.channel, default PHYSICAL_PARTNER, so
--     every existing row and every existing insert path keeps its meaning.
--   * partners.is_direct_online marks the ONE house row that owns online QRs
--     (same pattern as is_central_stock, 0026). It never earns commission
--     (CHECK), never has a login, never sends or receives physical cards.
--     orders/ledger keep their NOT NULL partner attribution, so the payment
--     code is untouched: an online order snapshots commission 0 and its
--     COMMISSION_EARNED ledger row is 0 — no partner is ever credited.
--   * app_create_direct_online_qr(token): the only way to mint an online QR —
--     one batch of one card, AVAILABLE, owned by the house row. The caller
--     claims it at once through the normal start flow. A global hourly cap is
--     the database backstop behind the app's per-IP rate limits.
--
-- Backward compatible: columns are additive with defaults (metadata-only in
-- PG 11+), no existing row changes value, no existing function or policy is
-- altered. Rollback: docs/online-gift/rollback-0033.sql.
-- =============================================================================

create type qr_channel as enum ('PHYSICAL_PARTNER', 'DIRECT_ONLINE');
--> statement-breakpoint

alter table qr_batches add column channel qr_channel not null default 'PHYSICAL_PARTNER';
--> statement-breakpoint
alter table qr_codes add column channel qr_channel not null default 'PHYSICAL_PARTNER';
--> statement-breakpoint
create index qr_codes_direct_online_created_idx on qr_codes (created_at) where channel = 'DIRECT_ONLINE';
--> statement-breakpoint

alter table partners add column is_direct_online boolean not null default false;
--> statement-breakpoint
create unique index partners_one_direct_online on partners ((true)) where is_direct_online;
--> statement-breakpoint
-- The house row never earns commission and is never central stock.
alter table partners add constraint partners_direct_online_house
  check (not is_direct_online or (commission_rate_bps = 0 and not is_central_stock));
--> statement-breakpoint

-- Only migrations set or clear the flag; the runtime role (admins included) cannot.
create or replace function enforce_partner_direct_online_flag() returns trigger
language plpgsql as $$
begin
  if new.is_direct_online is distinct from old.is_direct_online and current_user = 'app_runtime' then
    raise exception 'partners.% is_direct_online can be changed only by a migration', old.id
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
create trigger trg_partners_direct_online_flag
  before update of is_direct_online on partners
  for each row execute function enforce_partner_direct_online_flag();
--> statement-breakpoint

-- No logins: no member, no invitation.
create or replace function enforce_no_direct_online_login() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from partners p where p.id = new.partner_id and p.is_direct_online) then
    raise exception 'direct online channel % cannot have logins or members', new.partner_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
create trigger trg_partner_members_no_direct_online
  before insert or update of partner_id on partner_members
  for each row execute function enforce_no_direct_online_login();
--> statement-breakpoint
create trigger trg_partner_invitations_no_direct_online
  before insert or update of partner_id on partner_invitations
  for each row execute function enforce_no_direct_online_login();
--> statement-breakpoint

-- Channel integrity. A batch is DIRECT_ONLINE exactly when its partner is the
-- house row (so an admin can never print physical cards for it, and an online
-- QR can never sit in a store's batch); a QR's channel is its batch's; neither
-- ever changes after insert.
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
--> statement-breakpoint
create trigger trg_qr_batches_channel
  before insert or update of channel, partner_id on qr_batches
  for each row execute function enforce_qr_channel();
--> statement-breakpoint
create trigger trg_qr_codes_channel
  before insert or update of channel, batch_id on qr_codes
  for each row execute function enforce_qr_channel();
--> statement-breakpoint

-- Online QRs are not physical inventory: never transferred, and the house row
-- never sends or receives a handover.
create or replace function enforce_handover_physical_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'qr_handovers' then
    if exists (select 1 from partners p where p.id in (new.from_partner_id, new.to_partner_id) and p.is_direct_online) then
      raise exception 'the direct online channel has no physical cards to hand over' using errcode = 'check_violation';
    end if;
  elsif exists (select 1 from qr_codes q where q.id = new.qr_code_id and q.channel <> 'PHYSICAL_PARTNER') then
    raise exception 'QR % is not a physical card', new.qr_code_id using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
create trigger trg_qr_handovers_physical_only
  before insert on qr_handovers
  for each row execute function enforce_handover_physical_only();
--> statement-breakpoint
create trigger trg_qr_handover_items_physical_only
  before insert on qr_handover_items
  for each row execute function enforce_handover_physical_only();
--> statement-breakpoint

-- The house row. ACTIVE (its gifts are purchasable); suspending it is the
-- database-level off switch for online creation and online checkout.
insert into partners (slug, name, default_locale, country, currency, commission_rate_bps, status, is_direct_online)
values ('qr-starr-online', 'QR STARR Online', 'ka', 'GE', 'GEL', 0, 'ACTIVE', true);
--> statement-breakpoint

-- Mints one online QR. The token is generated by the app (nanoid, 24+ chars,
-- the same scheme as printed cards); a collision fails on the unique index.
create or replace function app_create_direct_online_qr(p_public_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_partner uuid;
  v_batch uuid;
  v_qr uuid;
  v_recent integer;
begin
  if p_public_token is null or p_public_token !~ '^[A-Za-z0-9_-]{24,64}$' then
    raise exception 'online_qr_bad_token' using errcode = 'invalid_parameter_value';
  end if;
  select p.id into v_partner from partners p where p.is_direct_online and p.status = 'ACTIVE';
  if v_partner is null then
    raise exception 'online_qr_channel_closed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  -- Backstop for every per-IP limit at once: at most 500 new online gifts per hour.
  perform pg_advisory_xact_lock(hashtext('app_create_direct_online_qr'));
  select count(*) into v_recent from qr_codes q where q.channel = 'DIRECT_ONLINE' and q.created_at > now() - interval '1 hour';
  if v_recent >= 500 then
    raise exception 'online_qr_capacity' using errcode = 'program_limit_exceeded';
  end if;

  insert into qr_batches (partner_id, label, quantity, channel)
  values (v_partner, 'online ' || to_char(now() at time zone 'Asia/Tbilisi', 'YYYY-MM-DD'), 1, 'DIRECT_ONLINE')
  returning id into v_batch;
  insert into qr_codes (public_token, batch_id, partner_id, status, channel)
  values (p_public_token, v_batch, v_partner, 'AVAILABLE', 'DIRECT_ONLINE')
  returning id into v_qr;
  return v_qr;
end;
$$;
--> statement-breakpoint
revoke execute on function app_create_direct_online_qr(text) from public;
--> statement-breakpoint
grant execute on function app_create_direct_online_qr(text) to app_runtime;
--> statement-breakpoint
revoke execute on function enforce_qr_channel() from public;
--> statement-breakpoint
revoke execute on function enforce_handover_physical_only() from public;
--> statement-breakpoint
revoke execute on function enforce_no_direct_online_login() from public;

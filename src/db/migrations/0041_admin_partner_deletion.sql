-- Admin partner deletion (docs/partners/PARTNER-DELETION.md).
--
-- An admin can delete any partner, whatever its status or history. The
-- partner row itself is never removed (orders, ledger, payouts, handovers and
-- analytics keep pointing at it): it is soft-deleted (deleted_at), forced to
-- SUSPENDED for good, loses every login, its pending invitations, its public
-- map locations and its contact details. Its cards are split three ways:
--
--   PRESERVED  anything a customer paid for or that carries money or
--              moderation history: ACTIVE / BLOCKED cards, any PAID /
--              refunded / REFUND_REQUIRED order, a captured or refunded
--              payment, a marketplace sale, an ACTIVE / BLOCKED / DELETED
--              greeting. Untouched: recipient URLs keep working.
--   PENDING    a bank payment that may still be charged (PENDING, or a
--              capture not yet settled) on a card that would otherwise be
--              removed. Deletion is refused until the bank has decided.
--   REMOVED    unused cards and abandoned unpaid drafts. Content is erased,
--              media queued for deletion (draft_media_cleanup, the existing
--              worker), checkout-only orders CANCELED, the token retired for
--              ever. A card nothing else refers to is deleted outright; a
--              card that orders (FAILED / CANCELED history), handovers,
--              scans or moderation reports still refer to is soft-deleted
--              (qr_codes.deleted_at), never counted in inventory again and
--              resolved as "not found". Cards never go back to central stock.
--
-- One transaction, admin only, audited, guarded by triggers.
-- Rollback: docs/partners/rollback-0041.sql (refuses once a partner has
-- been deleted).

alter table partners add column if not exists deleted_at timestamptz;
--> statement-breakpoint
alter table partners add column if not exists deleted_by uuid;
--> statement-breakpoint
alter table partners add constraint partners_deleted_suspended
  check (deleted_at is null or status = 'SUSPENDED');
--> statement-breakpoint
alter table qr_codes add column if not exists deleted_at timestamptz;
--> statement-breakpoint

-- Every deleted card's token, hashed: never minted again. No policies and no
-- grants: reached only by the functions and the insert trigger below.
create table if not exists retired_qr_tokens (
  token_sha256 text primary key,
  qr_code_id uuid not null,
  partner_id uuid not null,
  removal text not null check (removal in ('HARD_DELETED', 'SOFT_DELETED')),
  retired_by uuid,
  retired_at timestamptz not null default now()
);
--> statement-breakpoint
alter table retired_qr_tokens enable row level security;
--> statement-breakpoint
revoke all on retired_qr_tokens from public, anon, authenticated, service_role, app_runtime;
--> statement-breakpoint

create or replace function app_qr_token_sha256(p_token text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;
--> statement-breakpoint

-- =============================================================================
-- Guards
-- =============================================================================

-- A retired token is never minted again, by anyone.
create or replace function enforce_qr_token_not_retired() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from retired_qr_tokens r where r.token_sha256 = app_qr_token_sha256(new.public_token)) then
    raise exception 'qr token is retired and can never be reused' using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
drop trigger if exists trg_qr_codes_token_not_retired on qr_codes;
--> statement-breakpoint
create trigger trg_qr_codes_token_not_retired
  before insert on qr_codes
  for each row execute function enforce_qr_token_not_retired();
--> statement-breakpoint

-- The app can neither soft-delete a card itself nor touch one that is deleted.
create or replace function enforce_qr_code_deleted() returns trigger
language plpgsql as $$
begin
  if current_user <> 'app_runtime' then
    return new;
  end if;
  if old.deleted_at is not null then
    raise exception 'qr_codes.% is deleted', old.id using errcode = 'insufficient_privilege';
  end if;
  if new.deleted_at is not null then
    raise exception 'qr_codes.% can be deleted only through app_admin_delete_partner', old.id using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
drop trigger if exists trg_qr_codes_deleted on qr_codes;
--> statement-breakpoint
create trigger trg_qr_codes_deleted
  before update on qr_codes
  for each row execute function enforce_qr_code_deleted();
--> statement-breakpoint

-- Deletion is final: never undone, never reactivated. Only the function sets it.
create or replace function enforce_partner_deleted() returns trigger
language plpgsql as $$
begin
  if old.deleted_at is not null and (new.deleted_at is distinct from old.deleted_at or new.status <> 'SUSPENDED') then
    raise exception 'partners.% is deleted (final)', old.id using errcode = 'insufficient_privilege';
  end if;
  if old.deleted_at is not null and current_user = 'app_runtime' then
    raise exception 'partners.% is deleted and can no longer be changed', old.id using errcode = 'insufficient_privilege';
  end if;
  if old.deleted_at is null and new.deleted_at is not null and current_user = 'app_runtime' then
    raise exception 'partners.% can be deleted only through app_admin_delete_partner', old.id using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
drop trigger if exists trg_partners_deleted on partners;
--> statement-breakpoint
create trigger trg_partners_deleted
  before update on partners
  for each row execute function enforce_partner_deleted();
--> statement-breakpoint

-- A deleted partner gets no login, invitation, batch or public location again.
create or replace function enforce_partner_not_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'partner_locations' then
    -- A separate IF: PL/pgSQL resolves every field of one expression up front.
    if not new.is_public then
      return new;
    end if;
  end if;
  if exists (select 1 from partners p where p.id = new.partner_id and p.deleted_at is not null) then
    raise exception 'partner % is deleted', new.partner_id using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
drop trigger if exists trg_partner_members_not_deleted on partner_members;
--> statement-breakpoint
create trigger trg_partner_members_not_deleted
  before insert or update of partner_id on partner_members
  for each row execute function enforce_partner_not_deleted();
--> statement-breakpoint
drop trigger if exists trg_partner_invitations_not_deleted on partner_invitations;
--> statement-breakpoint
create trigger trg_partner_invitations_not_deleted
  before insert on partner_invitations
  for each row execute function enforce_partner_not_deleted();
--> statement-breakpoint
drop trigger if exists trg_qr_batches_not_deleted on qr_batches;
--> statement-breakpoint
create trigger trg_qr_batches_not_deleted
  before insert on qr_batches
  for each row execute function enforce_partner_not_deleted();
--> statement-breakpoint
drop trigger if exists trg_partner_locations_not_deleted on partner_locations;
--> statement-breakpoint
create trigger trg_partner_locations_not_deleted
  before insert or update on partner_locations
  for each row execute function enforce_partner_not_deleted();
--> statement-breakpoint
revoke all on function enforce_qr_token_not_retired() from public;
--> statement-breakpoint
revoke all on function enforce_qr_code_deleted() from public;
--> statement-breakpoint
revoke all on function enforce_partner_deleted() from public;
--> statement-breakpoint
revoke all on function enforce_partner_not_deleted() from public;
--> statement-breakpoint
revoke all on function app_qr_token_sha256(text) from public;
--> statement-breakpoint

-- =============================================================================
-- The plan: one classification of the partner's cards, shared by the
-- confirmation dialog (preview) and the deletion itself.
-- =============================================================================
create or replace function app_partner_deletion_plan(p_partner_id uuid)
returns table (qr_code_id uuid, greeting_id uuid, disposition text, hard boolean)
language sql stable security definer set search_path = public as $$
  with cards as (
    select q.id, q.status::text as qr_status, g.id as gid, g.status::text as g_status
      from qr_codes q left join greetings g on g.qr_code_id = q.id
     where q.partner_id = p_partner_id and q.deleted_at is null
  ), classified as (
    select c.*,
      case
        when c.qr_status = 'ACTIVE'
          or c.g_status = 'ACTIVE'
          or exists (select 1 from orders o where o.qr_code_id = c.id
                      and o.status in ('PAID', 'REFUNDED', 'PARTIALLY_REFUNDED', 'REFUND_REQUIRED'))
          or exists (select 1 from marketplace_orders m where m.qr_code_id = c.id)
          then 'PAID_PRESERVED'
        when exists (select 1 from payments p join orders o on o.id = p.order_id
                      where o.qr_code_id = c.id
                        and (p.status = 'PENDING'
                             or (p.status = 'SUCCEEDED' and o.status in ('PENDING_PAYMENT', 'FAILED', 'CANCELED'))))
          then 'PAYMENT_PENDING'
        when c.qr_status = 'BLOCKED'
          or c.g_status in ('BLOCKED', 'DELETED')
          or exists (select 1 from payments p join orders o on o.id = p.order_id
                      where o.qr_code_id = c.id and p.status in ('SUCCEEDED', 'REFUNDED'))
          then 'OTHER_PRESERVED'
        else 'REMOVE'
      end as disposition
    from cards c
  )
  select c.id, c.gid, c.disposition,
         c.disposition = 'REMOVE'
         and not exists (select 1 from orders o where o.qr_code_id = c.id)
         and not exists (select 1 from qr_handover_items i where i.qr_code_id = c.id)
         and not exists (select 1 from analytics_events e where e.qr_code_id = c.id)
         and not exists (select 1 from analytics_events e where c.gid is not null and e.greeting_id = c.gid)
         and not exists (select 1 from reports r where c.gid is not null and r.greeting_id = c.gid)
    from classified c
$$;
--> statement-breakpoint
revoke all on function app_partner_deletion_plan(uuid) from public;
--> statement-breakpoint

-- What the confirmation dialog shows. Admin only.
create or replace function app_admin_partner_deletion_preview(p_partner_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_partner partners%rowtype;
  v_result jsonb;
begin
  if app_current_user_id() is null or not app_is_admin() then
    raise exception 'partner_delete_forbidden' using errcode = 'P0001';
  end if;
  select * into v_partner from partners where id = p_partner_id;
  if not found or v_partner.is_direct_online then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  with plan as (select * from app_partner_deletion_plan(p_partner_id)),
  removed as (select * from plan where disposition = 'REMOVE')
  select jsonb_build_object(
    'partnerId', v_partner.id,
    'name', v_partner.name,
    'deleted', v_partner.deleted_at is not null,
    'protected', v_partner.is_central_stock,
    'qrToDelete', (select count(*) from removed),
    'qrHardDelete', (select count(*) from removed where hard),
    'qrSoftDelete', (select count(*) from removed where not hard),
    'draftsToRemove', (select count(*) from removed where greeting_id is not null),
    'mediaFiles', (select count(*) from greeting_content gc join removed r on r.greeting_id = gc.greeting_id where gc.storage_key is not null),
    'ordersToCancel', (select count(*) from orders o join removed r on r.qr_code_id = o.qr_code_id where o.status = 'PENDING_PAYMENT'),
    'paidPreserved', (select count(*) from plan where disposition = 'PAID_PRESERVED'),
    'otherPreserved', (select count(*) from plan where disposition = 'OTHER_PRESERVED'),
    'paymentPending', (select count(*) from plan where disposition = 'PAYMENT_PENDING'),
    'logins', (select count(*) from partner_members m where m.partner_id = p_partner_id),
    'pendingInvitations', (select count(*) from partner_invitations i where i.partner_id = p_partner_id and i.status = 'PENDING'),
    'publicLocations', (select count(*) from partner_locations l where l.partner_id = p_partner_id and l.is_public)
  ) into v_result;
  return v_result;
end;
$$;
--> statement-breakpoint
revoke all on function app_admin_partner_deletion_preview(uuid) from public;
--> statement-breakpoint
grant execute on function app_admin_partner_deletion_preview(uuid) to app_runtime;
--> statement-breakpoint

-- The deletion. p_expected_* are the numbers the admin confirmed: if anything
-- changed since the preview, nothing happens ('counts_changed').
create or replace function app_admin_delete_partner(
  p_partner_id uuid,
  p_expected_qr_to_delete integer,
  p_expected_paid_preserved integer
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := app_current_user_id();
  v_partner partners%rowtype;
  v_remove uuid[];
  v_hard uuid[];
  v_soft uuid[];
  v_greet_remove uuid[];
  v_greet_hard uuid[];
  v_paid integer;
  v_other integer;
  v_pending integer;
  v_media integer;
  v_content integer;
  v_orders integer;
  v_batches integer;
  v_members integer;
  v_invites integer;
  v_locations integer;
  v_result jsonb;
begin
  if v_user is null or not app_is_admin() then
    raise exception 'partner_delete_forbidden' using errcode = 'P0001';
  end if;

  select * into v_partner from partners where id = p_partner_id for update;
  if not found or v_partner.is_direct_online then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;
  if v_partner.is_central_stock then
    raise exception 'partner_protected' using errcode = 'P0001';
  end if;
  if v_partner.deleted_at is not null then
    raise exception 'partner_already_deleted' using errcode = 'P0001';
  end if;

  -- Same lock order as the draft expiry and the edit guard (greeting, then
  -- card): a concurrent edit, claim or expiry finishes first or waits.
  perform 1 from greetings g join qr_codes q on q.id = g.qr_code_id
   where q.partner_id = p_partner_id and q.deleted_at is null
   order by g.id for update of g;
  perform 1 from qr_codes q where q.partner_id = p_partner_id and q.deleted_at is null
   order by q.id for update;

  create temp table if not exists pg_temp.partner_deletion_plan (
    qr_code_id uuid, greeting_id uuid, disposition text, hard boolean
  ) on commit drop;
  delete from pg_temp.partner_deletion_plan;
  insert into pg_temp.partner_deletion_plan select * from app_partner_deletion_plan(p_partner_id);

  select coalesce(array_agg(qr_code_id) filter (where disposition = 'REMOVE'), '{}'),
         coalesce(array_agg(qr_code_id) filter (where disposition = 'REMOVE' and hard), '{}'),
         coalesce(array_agg(qr_code_id) filter (where disposition = 'REMOVE' and not hard), '{}'),
         coalesce(array_agg(greeting_id) filter (where disposition = 'REMOVE' and greeting_id is not null), '{}'),
         coalesce(array_agg(greeting_id) filter (where disposition = 'REMOVE' and hard and greeting_id is not null), '{}'),
         count(*) filter (where disposition = 'PAID_PRESERVED'),
         count(*) filter (where disposition = 'OTHER_PRESERVED'),
         count(*) filter (where disposition = 'PAYMENT_PENDING')
    into v_remove, v_hard, v_soft, v_greet_remove, v_greet_hard, v_paid, v_other, v_pending
    from pg_temp.partner_deletion_plan;

  if v_pending > 0 then
    raise exception 'payment_pending' using errcode = 'P0001', detail = v_pending::text;
  end if;
  if p_expected_qr_to_delete is distinct from cardinality(v_remove)
     or p_expected_paid_preserved is distinct from v_paid then
    raise exception 'counts_changed' using errcode = 'P0001';
  end if;

  -- 1. Abandoned drafts: media queued (only the greeting's own folder), content erased.
  insert into draft_media_cleanup (storage_key, greeting_id, qr_code_id)
  select gc.storage_key, g.id, g.qr_code_id
    from greeting_content gc join greetings g on g.id = gc.greeting_id
   where g.id = any(v_greet_remove) and gc.storage_key is not null
     and gc.storage_key like 'partners/' || p_partner_id || '/greetings/' || g.id || '/%';
  get diagnostics v_media = row_count;
  delete from greeting_content where greeting_id = any(v_greet_remove);
  get diagnostics v_content = row_count;

  -- 2. Checkout-only orders (no bank attempt that can still be charged, checked above).
  update orders set status = 'CANCELED' where qr_code_id = any(v_remove) and status = 'PENDING_PAYMENT';
  get diagnostics v_orders = row_count;

  -- 3. Tokens retired for ever, then the cards removed.
  insert into retired_qr_tokens (token_sha256, qr_code_id, partner_id, removal, retired_by)
  select app_qr_token_sha256(q.public_token), q.id, q.partner_id,
         case when q.id = any(v_hard) then 'HARD_DELETED' else 'SOFT_DELETED' end, v_user
    from qr_codes q where q.id = any(v_remove)
  on conflict (token_sha256) do nothing;

  delete from greetings where id = any(v_greet_hard);
  delete from qr_codes where id = any(v_hard);

  update greetings
     set edit_token_hash = null, unlock_at = null, unlock_time_zone = null,
         draft_started_at = null, draft_activity_at = null,
         version = version + 1, updated_at = now()
   where id = any(v_greet_remove) and not (id = any(v_greet_hard));
  update qr_codes set deleted_at = now() where id = any(v_soft);

  -- 4. Batches left with no card and no handover history.
  delete from qr_batches b
   where b.partner_id = p_partner_id
     and not exists (select 1 from qr_codes q where q.batch_id = b.id)
     and not exists (select 1 from qr_handovers h where h.result_batch_id = b.id)
     and not exists (select 1 from qr_handover_items i where i.from_batch_id = b.id);
  get diagnostics v_batches = row_count;

  -- 5. Access and listings.
  delete from partner_members where partner_id = p_partner_id;
  get diagnostics v_members = row_count;
  update partner_invitations set status = 'REVOKED', revoked_by = v_user, revoked_at = now()
   where partner_id = p_partner_id and status = 'PENDING';
  get diagnostics v_invites = row_count;
  update partner_locations set is_public = false, updated_at = now()
   where partner_id = p_partner_id and is_public;
  get diagnostics v_locations = row_count;

  update partners
     set status = 'SUSPENDED', deleted_at = now(), deleted_by = v_user,
         contact_email = null, contact_phone = null, updated_at = now()
   where id = p_partner_id;

  v_result := jsonb_build_object(
    'qrDeleted', cardinality(v_remove),
    'qrHardDeleted', cardinality(v_hard),
    'qrSoftDeleted', cardinality(v_soft),
    'draftsRemoved', cardinality(v_greet_remove),
    'contentRemoved', v_content,
    'mediaQueued', v_media,
    'ordersCanceled', v_orders,
    'batchesRemoved', v_batches,
    'paidPreserved', v_paid,
    'otherPreserved', v_other,
    'loginsRevoked', v_members,
    'invitationsRevoked', v_invites,
    'locationsHidden', v_locations,
    'previousStatus', v_partner.status
  );

  insert into audit_logs (actor_type, actor_id, action, target_type, target_id, metadata)
  values ('ADMIN', v_user, 'PARTNER_DELETED', 'partner', p_partner_id::text, v_result);

  return v_result;
end;
$$;
--> statement-breakpoint
revoke all on function app_admin_delete_partner(uuid, integer, integer) from public;
--> statement-breakpoint
grant execute on function app_admin_delete_partner(uuid, integer, integer) to app_runtime;

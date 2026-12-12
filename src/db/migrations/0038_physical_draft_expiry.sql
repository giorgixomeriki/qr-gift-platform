-- Automatic expiry of abandoned physical-card drafts (FA-01, automatic half).
-- docs/drafts/PHYSICAL_DRAFT_EXPIRY.md has the design; lib/greetings/draft-session.ts the app side.
--
-- A shop employee scans a printed card, starts a greeting, walks away without
-- paying and puts the card back on the shelf. Until now the card stayed DRAFT
-- for ever (only an admin could release it after 24 h, 0024). From here on a
-- PHYSICAL_PARTNER draft with no meaningful activity for the configured idle
-- time (the app passes it; default 5 minutes) is expired: its content is
-- erased, its edit token stops working and the card is AVAILABLE again with
-- the same token, URL, partner and batch. Direct online gifts and marketplace
-- cards are never touched.
--
-- Additive: two nullable columns, one index, one queue table, five functions.
-- The stale-session triggers are 0039, applied only once code that sets
-- app.edit_session_hash is live (old code would be refused by them). Existing rows: only DRAFT greetings get a backfilled
-- activity time. Nothing else is changed. Re-runnable after
-- docs/drafts/rollback-0038.sql (which keeps the columns and the queue).

-- =============================================================================
-- 1. Draft session bookkeeping on the greeting row.
-- =============================================================================
-- draft_started_at   when the current sender claimed the card (startGreeting).
--                    Orders created before it belong to an earlier, already
--                    expired or released session and never protect this one.
-- draft_activity_at  the last MEANINGFUL edit (typing saved, upload, theme,
--                    design, preview, an explicit activity ping). Page loads,
--                    polling and background tabs never move it.
alter table greetings add column if not exists draft_started_at timestamptz;
--> statement-breakpoint
alter table greetings add column if not exists draft_activity_at timestamptz;
--> statement-breakpoint
update greetings g
   set draft_started_at = g.created_at,
       draft_activity_at = greatest(
         g.updated_at,
         coalesce((select max(c.updated_at) from greeting_content c where c.greeting_id = g.id), g.updated_at)
       )
 where g.status = 'DRAFT' and g.draft_activity_at is null;
--> statement-breakpoint
create index if not exists greetings_draft_activity_idx on greetings (draft_activity_at) where status = 'DRAFT';
--> statement-breakpoint

-- =============================================================================
-- 2. Media of expired drafts: a cleanup queue, emptied by the app.
-- =============================================================================
-- Storage objects cannot be removed from SQL, so the expiry records the exact
-- keys of the erased content rows and the app deletes them (Storage API).
-- Each key is deleted twice: at once, and again after the longest a signed
-- upload URL can still be used (an upload that was already under way when the
-- draft expired would otherwise leave an orphan). Only exact keys of the
-- expired greeting's own folder are ever queued; a key still referenced by any
-- content row is skipped, never deleted. No policies: app_runtime reaches the
-- table only through the functions below.
create table if not exists draft_media_cleanup (
  id uuid primary key default gen_random_uuid(),
  storage_key text not null,
  greeting_id uuid not null,
  qr_code_id uuid not null,
  enqueued_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  passes_done integer not null default 0,
  last_error text,
  done_at timestamptz,
  outcome text
);
--> statement-breakpoint
create index if not exists draft_media_cleanup_due_idx on draft_media_cleanup (next_attempt_at) where done_at is null;
--> statement-breakpoint
alter table draft_media_cleanup enable row level security;
--> statement-breakpoint

-- =============================================================================
-- 3. The expiry itself: one card, atomically, with every protection.
-- =============================================================================
-- Returns what happened, as a word the app maps:
--   EXPIRED             content erased, token cleared, card AVAILABLE, audited
--   NOT_FOUND           no greeting for this card (an untouched card)
--   NOT_DRAFT           the card or greeting is not DRAFT (ACTIVE, BLOCKED,
--                       already AVAILABLE ...): never touched
--   NOT_PHYSICAL        a direct online / marketplace card: never touched
--   PARTNER_INACTIVE    a suspended partner's card: left for an admin
--   ACTIVE_RECENTLY     edited within the idle window
--   UPLOAD_IN_PROGRESS  a media upload was started within the upload grace
--   PAYMENT_OPEN        an order is PENDING_PAYMENT or a charge is pending /
--                       captured, or a payment attempt is younger than the
--                       payment grace (the buyer may be at the bank)
--   ORDER_BLOCKS        an order of this session is PAID / REFUND_REQUIRED /
--                       REFUNDED ...: never reset, left for an admin
--
-- Lock order is greeting, then card (FOR NO KEY UPDATE, which does not block
-- the KEY SHARE an order insert takes), the same order the edit guard uses, so
-- an expiry and an edit of the same draft serialize instead of deadlocking.
-- Bounds: idle 60 s .. 24 h, grace 60 s .. 24 h, whatever the caller passes.
create or replace function app_expire_abandoned_draft(
  p_qr_id uuid,
  p_idle_seconds integer,
  p_upload_grace_seconds integer,
  p_payment_grace_seconds integer,
  p_trigger text
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_idle interval := make_interval(secs => greatest(60, least(coalesce(p_idle_seconds, 300), 86400)));
  v_upload interval := make_interval(secs => greatest(60, least(coalesce(p_upload_grace_seconds, 900), 86400)));
  v_payment interval := make_interval(secs => greatest(60, least(coalesce(p_payment_grace_seconds, 1800), 86400)));
  g record;
  q record;
  v_since timestamptz;
  v_last timestamptz;
  v_keys text[];
  v_content integer;
  v_closed integer;
begin
  select id, status, qr_code_id, draft_started_at, draft_activity_at, updated_at, created_at
    into g from greetings where qr_code_id = p_qr_id for update;
  if not found then return 'NOT_FOUND'; end if;

  select id, status, channel, partner_id into q from qr_codes where id = p_qr_id for no key update;
  if not found then return 'NOT_FOUND'; end if;
  if q.status <> 'DRAFT' or g.status <> 'DRAFT' then return 'NOT_DRAFT'; end if;
  if q.channel <> 'PHYSICAL_PARTNER' then return 'NOT_PHYSICAL'; end if;
  if not app_partner_is_active(q.partner_id) then return 'PARTNER_INACTIVE'; end if;

  v_since := coalesce(g.draft_started_at, g.created_at);

  -- Any open order on the card, whichever session opened it: the bank decides first.
  if exists (select 1 from orders o where o.qr_code_id = p_qr_id and o.status = 'PENDING_PAYMENT') then
    return 'PAYMENT_OPEN';
  end if;
  -- A charge that is pending or captured on a closed order (a late bank
  -- confirmation on its way to REFUND_REQUIRED): leave it to reconciliation.
  if exists (
    select 1 from payments p join orders o on o.id = p.order_id
     where o.qr_code_id = p_qr_id and p.status in ('PENDING', 'SUCCEEDED') and o.status in ('FAILED', 'CANCELED')
  ) then
    return 'PAYMENT_OPEN';
  end if;
  -- A paid order on a DRAFT card (activation failed), from whichever session,
  -- or any of this session's orders other than FAILED / CANCELED (refunded,
  -- awaiting a refund): an anomaly for a human, never reset. An earlier
  -- session's REFUND_REQUIRED / REFUNDED order (a late capture after that
  -- draft expired) does not hold the card for ever.
  if exists (
    select 1 from orders o
     where o.qr_code_id = p_qr_id
       and (o.status in ('PAID', 'PARTIALLY_REFUNDED')
            or (o.created_at >= v_since and o.status not in ('FAILED', 'CANCELED')))
  ) then
    return 'ORDER_BLOCKS';
  end if;

  v_last := greatest(
    coalesce(g.draft_activity_at, g.updated_at),
    coalesce((select max(c.updated_at) from greeting_content c where c.greeting_id = g.id), g.updated_at)
  );
  if v_last > now() - v_idle then return 'ACTIVE_RECENTLY'; end if;

  if exists (
    select 1 from greeting_content c
     where c.greeting_id = g.id and c.status = 'PENDING' and c.storage_key is not null and c.created_at > now() - v_upload
  ) then
    return 'UPLOAD_IN_PROGRESS';
  end if;

  -- A buyer who went to the bank in this session keeps the draft for the
  -- payment grace after the latest attempt, even once it failed: they come
  -- back to a draft they can pay again, not a blank card.
  if exists (
    select 1 from orders o
     where o.qr_code_id = p_qr_id and o.created_at >= v_since and o.created_at > now() - v_payment
  ) or exists (
    select 1 from payments p join orders o on o.id = p.order_id
     where o.qr_code_id = p_qr_id and o.created_at >= v_since and p.created_at > now() - v_payment
  ) then
    return 'PAYMENT_OPEN';
  end if;

  -- Expire. Only this greeting's own keys, in its own folder, are queued.
  select coalesce(array_agg(c.storage_key) filter (where c.storage_key is not null), '{}'), count(*)
    into v_keys, v_content
    from greeting_content c where c.greeting_id = g.id;

  insert into draft_media_cleanup (storage_key, greeting_id, qr_code_id)
  select k, g.id, p_qr_id from unnest(v_keys) as k
   where k like 'partners/' || q.partner_id || '/greetings/' || g.id || '/%';

  delete from greeting_content where greeting_id = g.id;

  update greetings
     set edit_token_hash = null,
         unlock_at = null,
         unlock_time_zone = null,
         draft_started_at = null,
         draft_activity_at = null,
         version = version + 1,
         updated_at = now()
   where id = g.id;

  update qr_codes set status = 'AVAILABLE' where id = p_qr_id;

  select count(*) into v_closed from orders o where o.qr_code_id = p_qr_id and o.created_at >= v_since;

  insert into audit_logs (actor_type, actor_id, action, target_type, target_id, metadata)
  values ('SYSTEM', null, 'QR_DRAFT_EXPIRED', 'qr_code', p_qr_id::text, jsonb_build_object(
    'greetingId', g.id,
    'partnerId', q.partner_id,
    'trigger', left(coalesce(p_trigger, 'unknown'), 40),
    'idleSeconds', floor(extract(epoch from now() - v_last))::int,
    'timeoutSeconds', extract(epoch from v_idle)::int,
    'removedContent', v_content,
    'queuedMedia', coalesce(array_length(v_keys, 1), 0),
    'closedOrders', v_closed
  ));

  return 'EXPIRED';
end;
$$;
--> statement-breakpoint
revoke execute on function app_expire_abandoned_draft(uuid, integer, integer, integer, text) from public;
--> statement-breakpoint
grant execute on function app_expire_abandoned_draft(uuid, integer, integer, integer, text) to app_runtime;
--> statement-breakpoint

-- Sweep: every idle physical draft, oldest first, at most p_limit per call.
-- A card that cannot be expired (protected) is simply reported, never forced.
create or replace function app_expire_abandoned_drafts(
  p_idle_seconds integer,
  p_upload_grace_seconds integer,
  p_payment_grace_seconds integer,
  p_limit integer
) returns table (qr_code_id uuid, outcome text)
language plpgsql security definer set search_path = public as $$
declare
  v_idle interval := make_interval(secs => greatest(60, least(coalesce(p_idle_seconds, 300), 86400)));
  r record;
begin
  for r in
    select q.id
      from qr_codes q
      join greetings g on g.qr_code_id = q.id
     where q.status = 'DRAFT' and q.channel = 'PHYSICAL_PARTNER' and g.status = 'DRAFT'
       and coalesce(g.draft_activity_at, g.updated_at) <= now() - v_idle
     order by coalesce(g.draft_activity_at, g.updated_at)
     limit greatest(1, least(coalesce(p_limit, 100), 500))
  loop
    qr_code_id := r.id;
    outcome := app_expire_abandoned_draft(r.id, p_idle_seconds, p_upload_grace_seconds, p_payment_grace_seconds, 'sweep');
    return next;
  end loop;
end;
$$;
--> statement-breakpoint
revoke execute on function app_expire_abandoned_drafts(integer, integer, integer, integer) from public;
--> statement-breakpoint
grant execute on function app_expire_abandoned_drafts(integer, integer, integer, integer) to app_runtime;
--> statement-breakpoint

-- =============================================================================
-- 4. The edit guard: every draft mutation's first statement.
-- =============================================================================
-- Locks the greeting row for the rest of the caller's transaction and checks,
-- under that lock, that the presented token hash is still THE token of this
-- draft. An expiry that committed first has cleared the hash (TOKEN_MISMATCH);
-- an expiry that comes second waits for this transaction and then sees the
-- fresh activity. Lazily expires an idle draft (EXPIRED: the caller commits
-- and refuses the edit). p_touch = a meaningful edit: moves draft_activity_at.
--   OK | NOT_FOUND | TOKEN_MISMATCH | NOT_DRAFT | EXPIRED
create or replace function app_draft_session_guard(
  p_greeting_id uuid,
  p_token_hash text,
  p_touch boolean,
  p_idle_seconds integer,
  p_upload_grace_seconds integer,
  p_payment_grace_seconds integer,
  p_expiry_enabled boolean
) returns text
language plpgsql security definer set search_path = public as $$
declare
  g record;
begin
  select id, status, qr_code_id, edit_token_hash into g from greetings where id = p_greeting_id for update;
  if not found then return 'NOT_FOUND'; end if;
  if p_token_hash is null or g.edit_token_hash is null or g.edit_token_hash <> p_token_hash then
    return 'TOKEN_MISMATCH';
  end if;
  if g.status <> 'DRAFT' then return 'NOT_DRAFT'; end if;

  if p_expiry_enabled and app_expire_abandoned_draft(
       g.qr_code_id, p_idle_seconds, p_upload_grace_seconds, p_payment_grace_seconds, 'edit'
     ) = 'EXPIRED' then
    return 'EXPIRED';
  end if;

  if p_touch then
    update greetings set draft_activity_at = now() where id = p_greeting_id;
  end if;
  return 'OK';
end;
$$;
--> statement-breakpoint
revoke execute on function app_draft_session_guard(uuid, text, boolean, integer, integer, integer, boolean) from public;
--> statement-breakpoint
grant execute on function app_draft_session_guard(uuid, text, boolean, integer, integer, integer, boolean) to app_runtime;
--> statement-breakpoint

-- =============================================================================
-- 5. Media cleanup queue: claim due keys, report the result.
-- =============================================================================
-- Claim leases each row for 10 minutes (a crashed worker's rows come back).
-- A key that any content row references again is closed as REFERENCED and
-- never handed out for deletion.
create or replace function app_claim_draft_media_cleanup(p_limit integer)
returns table (id uuid, storage_key text)
language plpgsql security definer set search_path = public as $$
begin
  update draft_media_cleanup d
     set done_at = now(), outcome = 'REFERENCED'
   where d.done_at is null and d.next_attempt_at <= now()
     and exists (select 1 from greeting_content c where c.storage_key = d.storage_key);

  return query
  update draft_media_cleanup d
     set next_attempt_at = now() + interval '10 minutes'
   where d.id in (
     select d2.id from draft_media_cleanup d2
      where d2.done_at is null and d2.next_attempt_at <= now()
      order by d2.next_attempt_at
      limit greatest(1, least(coalesce(p_limit, 50), 200))
      for update skip locked
   )
  returning d.id, d.storage_key;
end;
$$;
--> statement-breakpoint
revoke execute on function app_claim_draft_media_cleanup(integer) from public;
--> statement-breakpoint
grant execute on function app_claim_draft_media_cleanup(integer) to app_runtime;
--> statement-breakpoint

-- Second pass 2 h 5 min after queueing: Supabase signed upload URLs live 2 h.
create or replace function app_finish_draft_media_cleanup(p_id uuid, p_ok boolean, p_error text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_ok then
    update draft_media_cleanup d
       set passes_done = d.passes_done + 1,
           last_error = null,
           done_at = case when d.passes_done + 1 >= 2 then now() else null end,
           outcome = case when d.passes_done + 1 >= 2 then 'DELETED' else null end,
           next_attempt_at = greatest(now(), d.enqueued_at + interval '2 hours 5 minutes')
     where d.id = p_id and d.done_at is null;
  else
    update draft_media_cleanup d
       set last_error = left(coalesce(p_error, 'error'), 200),
           next_attempt_at = now() + interval '15 minutes'
     where d.id = p_id and d.done_at is null;
  end if;
end;
$$;
--> statement-breakpoint
revoke execute on function app_finish_draft_media_cleanup(uuid, boolean, text) from public;
--> statement-breakpoint
grant execute on function app_finish_draft_media_cleanup(uuid, boolean, text) to app_runtime;
--> statement-breakpoint

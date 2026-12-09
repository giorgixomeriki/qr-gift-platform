-- Restores 0038's app_expire_abandoned_draft (any PENDING_PAYMENT order protects the draft).
-- Run as the migrations role, then: delete from drizzle.__drizzle_migrations where created_at = 1796630400000;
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

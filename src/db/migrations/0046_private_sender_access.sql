-- =============================================================================
-- 0046: Private sender access (sender link, "opened" marker, optional email).
--
-- Until now the only proof of being a greeting's sender was the edit-token
-- cookie of the browser that made it (greetings.edit_token_hash). This adds a
-- second, independent capability: private sender links. A link's token is 256
-- random bits; only its keyed hash (HMAC, lib/greetings/sender-access.ts) is
-- stored. It is unrelated to the QR's public token and gives READ access to the
-- sender's private page plus managing the link and the notification email —
-- never editing, payment or anything of another greeting.
--
--   greeting_sender_access  one row per greeting: first opening, revocation,
--                           the optional verified email and what was notified.
--   greeting_sender_tokens  hashes of the links in force. 'link' = the one the
--                           sender keeps (at most one); 'email' = the link
--                           inside a notification email. Replacing or turning
--                           off the link deletes them ALL, at once, everywhere.
--
-- Proof of sender = the edit-token hash (the original browser) OR a link-token
-- hash, checked in SQL by app_sender_proof() inside every function below. The
-- public token, a QR code or the recipient link never pass it.
--
-- As with 0045, app_runtime and the API roles have NO grant on the tables:
-- access is only through these SECURITY DEFINER functions, so partner and
-- admin dashboards and every other query path never see any of it.
--
-- Backward compatible: new tables and functions only. Used by the app only
-- while SENDER_ACCESS_ENABLED=1. Requires 0030 (public state) and 0045.
-- Rollback: docs/sender-access/rollback-0046.sql
-- =============================================================================

create table greeting_sender_access (
  greeting_id uuid primary key references greetings(id) on delete cascade,
  -- The recipient opened the envelope (their browser says so; link-preview bots never do).
  opened_at timestamptz,
  revoked_at timestamptz,
  email text check (email is null or (char_length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+$')),
  email_locale text not null default 'ka' check (email_locale in ('ka', 'en')),
  email_verified_at timestamptz,
  -- The sender's explicit consent to the email processing: when, and the SHA-256 of the exact sentence.
  email_consent_at timestamptz,
  email_consent_sha256 text check (email_consent_sha256 is null or email_consent_sha256 ~ '^[0-9a-f]{64}$'),
  notify_enabled boolean not null default false,
  -- A pending verification: the address is not used for anything else until the code is entered.
  pending_email text check (pending_email is null or char_length(pending_email) between 3 and 254),
  pending_locale text check (pending_locale is null or pending_locale in ('ka', 'en')),
  pending_consent_sha256 text,
  pending_at timestamptz,
  code_hash text check (code_hash is null or code_hash ~ '^[0-9a-f]{64}$'),
  code_expires_at timestamptz,
  code_attempts integer not null default 0 check (code_attempts between 0 and 5),
  codes_sent integer not null default 0 check (codes_sent between 0 and 10),
  -- At most one email about the reaction and one about the reply, ever.
  notified_reaction_at timestamptz,
  notified_reply_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint greeting_sender_access_notify_needs_email check (not notify_enabled or (email is not null and email_verified_at is not null and email_consent_at is not null))
);
--> statement-breakpoint
create table greeting_sender_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  greeting_id uuid not null references greetings(id) on delete cascade,
  kind text not null check (kind in ('link', 'email')),
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index greeting_sender_tokens_greeting_idx on greeting_sender_tokens (greeting_id);
--> statement-breakpoint
create unique index greeting_sender_tokens_one_link on greeting_sender_tokens (greeting_id) where kind = 'link';
--> statement-breakpoint
alter table greeting_sender_access enable row level security;
--> statement-breakpoint
alter table greeting_sender_tokens enable row level security;
--> statement-breakpoint
revoke all on greeting_sender_access, greeting_sender_tokens from anon, authenticated, service_role, app_runtime;
--> statement-breakpoint

-- 'edit' (the original browser), 'link' (a private link in force) or null. ACTIVE greetings only.
create or replace function app_sender_proof(p_greeting_id uuid, p_edit_hash text, p_token_hash text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when g.status <> 'ACTIVE' then null
    when p_edit_hash is not null and g.edit_token_hash is not null and g.edit_token_hash = p_edit_hash then 'edit'
    when p_token_hash is not null and exists (
      select 1 from greeting_sender_tokens t where t.token_hash = p_token_hash and t.greeting_id = g.id
    ) then 'link'
  end
  from greetings g
  where g.id = p_greeting_id
$$;
--> statement-breakpoint

-- The greeting a private link belongs to, or null (unknown, replaced and turned-off links look the same).
create or replace function app_sender_resolve_link(p_token_hash text) returns uuid
language sql stable security definer set search_path = public as $$
  select t.greeting_id
    from greeting_sender_tokens t
    join greetings g on g.id = t.greeting_id and g.status = 'ACTIVE'
   where t.token_hash = p_token_hash
$$;
--> statement-breakpoint

-- Creates the sender's private link. Without p_replace only when there has never been one (so loading a page
-- twice cannot invalidate a saved link, nor quietly undo turning it off); with p_replace every link in force
-- stops working first. 'created' | 'exists' | 'revoked' | 'denied'.
create or replace function app_sender_link_create(p_greeting_id uuid, p_edit_hash text, p_token_hash text, p_new_hash text, p_replace boolean) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_revoked timestamptz;
begin
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null then return 'denied'; end if;
  insert into greeting_sender_access (greeting_id) values (p_greeting_id) on conflict do nothing;
  select revoked_at into v_revoked from greeting_sender_access where greeting_id = p_greeting_id for update;
  -- Again under the lock: a replacement that just committed may have ended this very link.
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null then return 'denied'; end if;
  if app_greeting_public_state(p_greeting_id) not in ('OPEN', 'SCHEDULED') then return 'denied'; end if;
  if p_replace then
    delete from greeting_sender_tokens where greeting_id = p_greeting_id;
  else
    if v_revoked is not null then return 'revoked'; end if;
    if exists (select 1 from greeting_sender_tokens where greeting_id = p_greeting_id and kind = 'link') then return 'exists'; end if;
  end if;
  insert into greeting_sender_tokens (token_hash, greeting_id, kind) values (p_new_hash, p_greeting_id, 'link');
  update greeting_sender_access set revoked_at = null, updated_at = now() where greeting_id = p_greeting_id;
  return 'created';
end
$$;
--> statement-breakpoint

-- Turns every private link off (and with them the notification emails, which carry one).
create or replace function app_sender_link_revoke(p_greeting_id uuid, p_edit_hash text, p_token_hash text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null then return false; end if;
  insert into greeting_sender_access (greeting_id) values (p_greeting_id) on conflict do nothing;
  perform 1 from greeting_sender_access where greeting_id = p_greeting_id for update;
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null then return false; end if;
  delete from greeting_sender_tokens where greeting_id = p_greeting_id;
  update greeting_sender_access
     set revoked_at = now(), notify_enabled = false, updated_at = now(),
         pending_email = null, pending_locale = null, pending_consent_sha256 = null, pending_at = null, code_hash = null, code_expires_at = null
   where greeting_id = p_greeting_id;
  return true;
end
$$;
--> statement-breakpoint

-- Everything the sender's private page shows. No row without proof. A refunded or blocked greeting gives its
-- state and nothing else: no reaction, no reply, no link to share.
create or replace function app_sender_dashboard(p_greeting_id uuid, p_edit_hash text, p_token_hash text)
returns table (
  proof text, state text, public_token text, channel text, activated_at timestamptz, unlock_at timestamptz, unlock_time_zone text,
  opened_at timestamptz, reaction text, reply text, reacted_at timestamptz,
  link_exists boolean, link_revoked boolean, email text, notify_enabled boolean, pending_email text
)
language sql stable security definer set search_path = public as $$
  select p.proof, s.state,
         case when s.ok then q.public_token end, q.channel::text, g.activated_at, g.unlock_at, g.unlock_time_zone,
         case when s.ok then least(a.opened_at, r.created_at) end,
         case when s.ok then r.reaction end, case when s.ok then r.reply end, case when s.ok then r.updated_at end,
         exists (select 1 from greeting_sender_tokens t where t.greeting_id = g.id and t.kind = 'link'),
         a.revoked_at is not null,
         case when a.email_verified_at is not null then a.email end, coalesce(a.notify_enabled, false),
         case when a.code_expires_at > now() and a.code_attempts < 5 then a.pending_email end
    from greetings g
    join qr_codes q on q.id = g.qr_code_id
    cross join lateral (select app_sender_proof(g.id, p_edit_hash, p_token_hash) as proof) p
    cross join lateral (select x.state, x.state in ('OPEN', 'SCHEDULED') as ok from (select app_greeting_public_state(g.id) as state) x) s
    left join greeting_sender_access a on a.greeting_id = g.id
    left join greeting_reactions r on r.greeting_id = g.id
   where g.id = p_greeting_id and p.proof is not null
$$;
--> statement-breakpoint

-- The recipient opened the envelope. Like a reaction: the recipient link is the capability, first time only.
create or replace function app_mark_greeting_opened(p_public_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_greeting uuid;
begin
  select g.id into v_greeting
    from qr_codes q join greetings g on g.qr_code_id = q.id
   where q.public_token = p_public_token and q.deleted_at is null
   limit 1;
  if v_greeting is null or app_greeting_public_state(v_greeting) <> 'OPEN' then return false; end if;
  insert into greeting_sender_access as a (greeting_id, opened_at) values (v_greeting, now())
  on conflict (greeting_id) do update set opened_at = now(), updated_at = now() where a.opened_at is null;
  return found;
end
$$;
--> statement-breakpoint

-- A new verification code for an address. Nothing else is sent to it until the code is entered; an address
-- verified earlier stays in use until then. At most 10 codes per greeting, ever. 'ok' | 'limit' | 'denied'.
create or replace function app_sender_email_start(p_greeting_id uuid, p_edit_hash text, p_token_hash text, p_email text, p_locale text, p_code_hash text, p_consent_sha256 text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null
     or app_greeting_public_state(p_greeting_id) not in ('OPEN', 'SCHEDULED') then return 'denied'; end if;
  if p_consent_sha256 is null or p_consent_sha256 !~ '^[0-9a-f]{64}$' then return 'denied'; end if;
  insert into greeting_sender_access (greeting_id) values (p_greeting_id) on conflict do nothing;
  update greeting_sender_access
     set pending_email = p_email, pending_locale = p_locale, pending_consent_sha256 = p_consent_sha256, pending_at = now(),
         code_hash = p_code_hash, code_expires_at = now() + interval '15 minutes', code_attempts = 0,
         codes_sent = codes_sent + 1, updated_at = now()
   where greeting_id = p_greeting_id and codes_sent < 10 and revoked_at is null;
  return case when found then 'ok' else 'limit' end;
end
$$;
--> statement-breakpoint

-- 5 tries per code. 'ok' | 'wrong' | 'expired' | 'denied'.
create or replace function app_sender_email_verify(p_greeting_id uuid, p_edit_hash text, p_token_hash text, p_code_hash text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  a greeting_sender_access%rowtype;
begin
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null then return 'denied'; end if;
  select * into a from greeting_sender_access where greeting_id = p_greeting_id for update;
  if a.code_hash is null or a.pending_email is null or a.code_expires_at <= now() or a.code_attempts >= 5 then return 'expired'; end if;
  if a.code_hash is distinct from p_code_hash then
    update greeting_sender_access set code_attempts = code_attempts + 1, updated_at = now() where greeting_id = p_greeting_id;
    return 'wrong';
  end if;
  update greeting_sender_access
     set email = a.pending_email, email_locale = coalesce(a.pending_locale, 'ka'), email_verified_at = now(),
         email_consent_at = a.pending_at, email_consent_sha256 = a.pending_consent_sha256, notify_enabled = true,
         pending_email = null, pending_locale = null, pending_consent_sha256 = null, pending_at = null,
         code_hash = null, code_expires_at = null, code_attempts = 0, updated_at = now()
   where greeting_id = p_greeting_id;
  return 'ok';
end
$$;
--> statement-breakpoint

-- Notifications on/off, or (p_remove) forget the address altogether.
create or replace function app_sender_email_set(p_greeting_id uuid, p_edit_hash text, p_token_hash text, p_notify boolean, p_remove boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if app_sender_proof(p_greeting_id, p_edit_hash, p_token_hash) is null then return false; end if;
  if p_remove then
    update greeting_sender_access
       set email = null, email_verified_at = null, email_consent_at = null, email_consent_sha256 = null, notify_enabled = false,
           pending_email = null, pending_locale = null, pending_consent_sha256 = null, pending_at = null, code_hash = null, code_expires_at = null, updated_at = now()
     where greeting_id = p_greeting_id;
  else
    update greeting_sender_access set notify_enabled = p_notify, updated_at = now()
     where greeting_id = p_greeting_id and email_verified_at is not null and (not p_notify or revoked_at is null);
  end if;
  return found;
end
$$;
--> statement-breakpoint

-- Is there a notification to send now? Claims it atomically (so two saves never send two emails) and stores
-- the hash of the link the email will carry. One for the first reaction, one for the first reply: never more.
create or replace function app_sender_notification_claim(p_greeting_id uuid, p_new_hash text) returns table (email text, locale text, kind text)
language plpgsql volatile security definer set search_path = public as $$
declare
  a greeting_sender_access%rowtype;
  v_reply text;
  v_kind text;
begin
  select * into a from greeting_sender_access x where x.greeting_id = p_greeting_id for update;
  if a.greeting_id is null or not a.notify_enabled or a.email_verified_at is null or a.revoked_at is not null then return; end if;
  if app_greeting_public_state(p_greeting_id) <> 'OPEN' then return; end if;
  select r.reply into v_reply from greeting_reactions r where r.greeting_id = p_greeting_id;
  if not found then return; end if;
  if v_reply is not null and a.notified_reply_at is null then v_kind := 'reply';
  elsif a.notified_reaction_at is null then v_kind := 'reaction';
  else return;
  end if;
  update greeting_sender_access x
     set notified_reaction_at = coalesce(x.notified_reaction_at, now()),
         notified_reply_at = case when v_kind = 'reply' then now() else x.notified_reply_at end,
         updated_at = now()
   where x.greeting_id = p_greeting_id;
  insert into greeting_sender_tokens (token_hash, greeting_id, kind) values (p_new_hash, p_greeting_id, 'email');
  return query select a.email, a.email_locale, v_kind;
end
$$;
--> statement-breakpoint

-- The email could not be sent: its link is withdrawn and the next change by the recipient may try again.
create or replace function app_sender_notification_release(p_greeting_id uuid, p_new_hash text, p_kind text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from greeting_sender_tokens where token_hash = p_new_hash and greeting_id = p_greeting_id and kind = 'email';
  if not found then return; end if;
  update greeting_sender_access
     set notified_reaction_at = case when p_kind = 'reaction' then null else notified_reaction_at end,
         notified_reply_at = case when p_kind = 'reply' then null else notified_reply_at end
   where greeting_id = p_greeting_id;
end
$$;
--> statement-breakpoint
revoke execute on function
  app_sender_proof(uuid, text, text), app_sender_resolve_link(text), app_sender_link_create(uuid, text, text, text, boolean),
  app_sender_link_revoke(uuid, text, text), app_sender_dashboard(uuid, text, text), app_mark_greeting_opened(text),
  app_sender_email_start(uuid, text, text, text, text, text, text), app_sender_email_verify(uuid, text, text, text),
  app_sender_email_set(uuid, text, text, boolean, boolean), app_sender_notification_claim(uuid, text), app_sender_notification_release(uuid, text, text)
from public, anon, authenticated, service_role;
--> statement-breakpoint
grant execute on function
  app_sender_proof(uuid, text, text), app_sender_resolve_link(text), app_sender_link_create(uuid, text, text, text, boolean),
  app_sender_link_revoke(uuid, text, text), app_sender_dashboard(uuid, text, text), app_mark_greeting_opened(text),
  app_sender_email_start(uuid, text, text, text, text, text, text), app_sender_email_verify(uuid, text, text, text),
  app_sender_email_set(uuid, text, text, boolean, boolean), app_sender_notification_claim(uuid, text), app_sender_notification_release(uuid, text, text)
to app_runtime;

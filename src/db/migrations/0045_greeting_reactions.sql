-- =============================================================================
-- 0045: Recipient reactions (Premium Product Experience, Phase D).
--
-- After the greeting's ending, the recipient may leave one emotional reaction
-- (heart, love, happy, emotional, thankful, magical) and an optional short
-- reply. No registration and no personal data: the only identity is the
-- greeting itself (one row per greeting; changing the reaction updates it).
--
-- Access is ONLY through two SECURITY DEFINER functions; app_runtime and the
-- API roles have no grant on the table at all, so partners, admins' dashboards
-- and every other query path never see reactions or replies:
--
--   app_set_greeting_reaction(public_token, reaction, reply)
--     Knowing the recipient link is the capability (exactly like opening the
--     greeting). Writes only for an ACTIVE greeting behind an ACTIVE QR. The
--     app additionally checks the greeting is open (not scheduled, not
--     refund-suspended) before calling, and rate-limits per IP and greeting.
--     At most 20 changes per greeting (abuse cap).
--
--   app_greeting_reaction_for_sender(greeting_id, edit_token_hash)
--     The original sender only: the app hashes the sender's edit-token cookie
--     (HMAC, lib/security/edit-token.ts) and the row is returned only when it
--     equals greetings.edit_token_hash.
--
-- Backward compatible: a new table and two functions; nothing existing changes.
-- Rollback (docs/premium-experience/rollback-0045.sql):
--   drop function app_greeting_reaction_for_sender(uuid, text);
--   drop function app_set_greeting_reaction(text, text, text);
--   drop table greeting_reactions;   -- deletes reactions
--   delete the 0045 ledger row.
-- =============================================================================

create table greeting_reactions (
  greeting_id uuid primary key references greetings(id) on delete cascade,
  reaction text not null check (reaction in ('heart', 'love', 'happy', 'emotional', 'thankful', 'magical')),
  reply text check (reply is null or (char_length(reply) between 1 and 280 and reply !~ '[[:cntrl:]]' )),
  change_count integer not null default 0 check (change_count between 0 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
--> statement-breakpoint
alter table greeting_reactions enable row level security;
--> statement-breakpoint
revoke all on greeting_reactions from anon, authenticated, service_role;
--> statement-breakpoint
revoke all on greeting_reactions from app_runtime;
--> statement-breakpoint
create or replace function app_set_greeting_reaction(p_public_token text, p_reaction text, p_reply text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_greeting uuid;
  v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  if p_reaction not in ('heart', 'love', 'happy', 'emotional', 'thankful', 'magical') then
    return false;
  end if;
  if v_reply is not null and (char_length(v_reply) > 280 or v_reply ~ '[[:cntrl:]]') then
    return false;
  end if;
  select g.id into v_greeting
    from qr_codes q
    join greetings g on g.qr_code_id = q.id
   where q.public_token = p_public_token
     and q.deleted_at is null
     and q.status = 'ACTIVE'
     and g.status = 'ACTIVE'
     and (g.unlock_at is null or g.unlock_at <= now())
   limit 1;
  if v_greeting is null then
    return false;
  end if;
  insert into greeting_reactions as r (greeting_id, reaction, reply)
  values (v_greeting, p_reaction, v_reply)
  on conflict (greeting_id) do update
     set reaction = excluded.reaction,
         reply = excluded.reply,
         change_count = r.change_count + 1,
         updated_at = now()
   where r.change_count < 20;
  return found;
end
$$;
--> statement-breakpoint
create or replace function app_greeting_reaction_for_sender(p_greeting_id uuid, p_edit_token_hash text)
returns table (reaction text, reply text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.reaction, r.reply, r.updated_at
    from greeting_reactions r
    join greetings g on g.id = r.greeting_id
   where r.greeting_id = p_greeting_id
     and g.edit_token_hash is not null
     and p_edit_token_hash is not null
     and g.edit_token_hash = p_edit_token_hash
$$;
--> statement-breakpoint
revoke execute on function app_set_greeting_reaction(text, text, text) from public;
--> statement-breakpoint
revoke execute on function app_greeting_reaction_for_sender(uuid, text) from public;
--> statement-breakpoint
grant execute on function app_set_greeting_reaction(text, text, text) to app_runtime;
--> statement-breakpoint
grant execute on function app_greeting_reaction_for_sender(uuid, text) to app_runtime;

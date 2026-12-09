-- Stale edit sessions can never write into a draft (physical draft expiry, part 2).
-- docs/drafts/PHYSICAL_DRAFT_EXPIRY.md. Separate from 0038 on purpose: apply it
-- only AFTER the code that sets app.edit_session_hash (withDraftSession) is
-- live. Code without it would have every draft edit and checkout refused.
-- Rollback: docs/drafts/rollback-0038.sql (drops these triggers first).

-- =============================================================================
-- Backstop: a stale edit session can never write into a draft.
-- =============================================================================
-- The edit-session context (app.editable_greeting_id) was a capability over a
-- greeting id. A card's greeting row is reused by the next sender, so an old
-- session that passed its checks a moment before the expiry could, in theory,
-- write into the NEXT customer's draft. From here on every write made under
-- that context to a DRAFT greeting must also carry the hash of the draft's
-- CURRENT edit token (app.edit_session_hash, set by withDraftSession after the
-- guard). Reads are unchanged. Other roles and contexts (payment activation,
-- claim, admin, SECURITY DEFINER functions) are not app edit sessions and are
-- not affected. Not SECURITY DEFINER: current_user must be the caller.
create or replace function enforce_draft_edit_session() returns trigger
language plpgsql as $$
declare
  v_gid uuid;
  v_ctx uuid;
  v_status greeting_status;
  v_hash text;
begin
  if current_user <> 'app_runtime' then
    return coalesce(new, old);
  end if;
  v_ctx := nullif(current_setting('app.editable_greeting_id', true), '')::uuid;
  if v_ctx is null then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'greetings' then
    v_gid := old.id;
    v_status := old.status;
    v_hash := old.edit_token_hash;
  else
    if tg_op = 'DELETE' then v_gid := old.greeting_id; else v_gid := new.greeting_id; end if;
    select g.status, g.edit_token_hash into v_status, v_hash from greetings g where g.id = v_gid;
  end if;

  if v_gid is distinct from v_ctx or v_status is distinct from 'DRAFT' then
    return coalesce(new, old);
  end if;
  if v_hash is null or v_hash is distinct from nullif(current_setting('app.edit_session_hash', true), '') then
    raise exception 'greeting % edit session is no longer valid', v_gid using errcode = 'insufficient_privilege';
  end if;
  return coalesce(new, old);
end;
$$;
--> statement-breakpoint
drop trigger if exists trg_greetings_draft_edit_session on greetings;
--> statement-breakpoint
create trigger trg_greetings_draft_edit_session
  before update on greetings
  for each row execute function enforce_draft_edit_session();
--> statement-breakpoint
drop trigger if exists trg_greeting_content_draft_edit_session on greeting_content;
--> statement-breakpoint
create trigger trg_greeting_content_draft_edit_session
  before insert or update or delete on greeting_content
  for each row execute function enforce_draft_edit_session();
--> statement-breakpoint
drop trigger if exists trg_orders_draft_edit_session on orders;
--> statement-breakpoint
create trigger trg_orders_draft_edit_session
  before insert on orders
  for each row execute function enforce_draft_edit_session();
--> statement-breakpoint
drop trigger if exists trg_checkout_consents_draft_edit_session on checkout_consents;
--> statement-breakpoint
create trigger trg_checkout_consents_draft_edit_session
  before insert on checkout_consents
  for each row execute function enforce_draft_edit_session();
--> statement-breakpoint
revoke execute on function enforce_draft_edit_session() from public;

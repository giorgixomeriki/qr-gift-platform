-- =============================================================================
-- Recipient language (design audit 2026-12-10, Phase 1).
--
-- A recipient opening /g/{token} saw the interface in Georgian, whatever the
-- sender's language: the locale came only from the visitor's NEXT_LOCALE cookie,
-- else Georgian. The sender's language is already recorded, exactly, on the
-- checkout consent they accepted (checkout_consents.locale), but that table is
-- not readable in the public context.
--
-- This adds one read-only SECURITY DEFINER function. For the QR behind a public
-- token, it returns the language of the sender's latest accepted checkout
-- consent, and only while the greeting is ACTIVE (paid). It returns '' when the
-- greeting is ACTIVE but has no consent (marketplace or earlier orders), and
-- NULL otherwise (unknown token, draft, available card). It returns nothing
-- else: no ids, no dates.
--
-- No table, row or policy changes. Rollback: drop function
-- app_greeting_sender_locale(text); and delete the 0044 ledger row.
-- =============================================================================

create or replace function app_greeting_sender_locale(p_public_token text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
           select c.locale from checkout_consents c
            where c.greeting_id = g.id and c.locale in ('ka', 'en')
            order by c.accepted_at desc
            limit 1
         ), '')
    from qr_codes q
    join greetings g on g.qr_code_id = q.id
   where q.public_token = p_public_token
     and q.deleted_at is null
     and q.status = 'ACTIVE'
     and g.status = 'ACTIVE'
   limit 1
$$;
--> statement-breakpoint
revoke execute on function app_greeting_sender_locale(text) from public;
--> statement-breakpoint
grant execute on function app_greeting_sender_locale(text) to app_runtime;

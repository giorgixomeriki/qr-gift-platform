-- Rollback for 0044_recipient_locale. Safe at any time: one read-only function,
-- no data. Redeploy the previous code first (it does not call the function).
begin;
drop function if exists app_greeting_sender_locale(text);
delete from drizzle.__drizzle_migrations where created_at = 1796976000000;
commit;

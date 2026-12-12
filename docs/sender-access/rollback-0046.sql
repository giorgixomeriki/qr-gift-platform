-- Rollback for 0046_private_sender_access. Run with psql -1 as the migrations role,
-- AFTER unsetting SENDER_ACCESS_ENABLED (the code then never calls these functions).
-- Every private sender link stops working and every stored sender email is deleted.
-- Reactions (0045) and the original browser's access are untouched.
drop function if exists app_sender_notification_release(uuid, text, text);
drop function if exists app_sender_notification_claim(uuid, text);
drop function if exists app_sender_email_set(uuid, text, text, boolean, boolean);
drop function if exists app_sender_email_verify(uuid, text, text, text);
drop function if exists app_sender_email_start(uuid, text, text, text, text, text, text);
drop function if exists app_mark_greeting_opened(text);
drop function if exists app_sender_dashboard(uuid, text, text);
drop function if exists app_sender_link_revoke(uuid, text, text);
drop function if exists app_sender_link_create(uuid, text, text, text, boolean);
drop function if exists app_sender_resolve_link(text);
drop function if exists app_sender_proof(uuid, text, text);
drop table if exists greeting_sender_tokens;
drop table if exists greeting_sender_access;
delete from drizzle.__drizzle_migrations where created_at = 1797148800000;

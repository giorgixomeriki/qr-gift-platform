-- =============================================================================
-- Rollback of 0039_draft_edit_session_fence + 0038_physical_draft_expiry (automatic expiry of abandoned
-- physical-card drafts). docs/drafts/PHYSICAL_DRAFT_EXPIRY.md.
--
-- Prefer the switch first: PHYSICAL_DRAFT_EXPIRY_ENABLED=0 stops every expiry
-- without touching the schema (the stale-session fence stays on).
--
-- ORDER for a code rollback to a version without 0038 (e.g. 842842f):
--   run THIS FIRST, then redeploy the old version. Old code writes drafts
--   without app.edit_session_hash, so while the four *_draft_edit_session
--   triggers exist every draft edit and checkout of old code is refused.
--   Running this while new code is live is safe: the new code only loses the
--   database backstop and the expiry functions (its calls then fail, so do
--   not leave new code running on a rolled-back schema).
--
-- Kept on purpose (old code ignores them): greetings.draft_started_at /
-- draft_activity_at and the draft_media_cleanup table with its rows (keys
-- still to delete are listed by the query at the end; delete them by hand).
-- Drafts already expired stay expired (their content was the abandoned
-- sender's and is gone; cards are AVAILABLE).
-- =============================================================================
drop trigger if exists trg_greetings_draft_edit_session on greetings;
drop trigger if exists trg_greeting_content_draft_edit_session on greeting_content;
drop trigger if exists trg_orders_draft_edit_session on orders;
drop trigger if exists trg_checkout_consents_draft_edit_session on checkout_consents;
drop function if exists enforce_draft_edit_session();
drop function if exists app_draft_session_guard(uuid, text, boolean, integer, integer, integer, boolean);
drop function if exists app_expire_abandoned_drafts(integer, integer, integer, integer);
drop function if exists app_expire_abandoned_draft(uuid, integer, integer, integer, text);
drop function if exists app_claim_draft_media_cleanup(integer);
drop function if exists app_finish_draft_media_cleanup(uuid, boolean, text);

delete from drizzle.__drizzle_migrations where created_at in (1796457600000, 1796544000000);

-- Storage keys of expired drafts not yet deleted twice (remove in Storage by hand, then mark done):
select storage_key, passes_done, last_error from draft_media_cleanup where done_at is null order by enqueued_at;

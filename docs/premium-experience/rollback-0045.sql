-- Rollback for 0045_greeting_reactions. Run with psql -1 as the migrations role,
-- AFTER unsetting REACTIONS_ENABLED (the code then never calls these functions).
-- Deletes every stored reaction and reply.
drop function if exists app_greeting_reaction_for_sender(uuid, text);
drop function if exists app_set_greeting_reaction(text, text, text);
drop table if exists greeting_reactions;
delete from drizzle.__drizzle_migrations where created_at = 1797062400000;

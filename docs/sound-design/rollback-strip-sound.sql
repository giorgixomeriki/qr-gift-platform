-- Motion Sound Design: run BEFORE redeploying any pre-sound release (e.g. 8a66dc9).
-- Pre-sound code parses Create Your Own designs strictly, so a design row that
-- carries "sound" would fall back to the default design. This removes only that
-- key; every other byte of the design is kept. Idempotent; data-only; no schema change.
--   psql "$MIGRATIONS_DATABASE_URL" -1 -v ON_ERROR_STOP=1 -f docs/sound-design/rollback-strip-sound.sql
-- Afterwards: senders' sound choices are gone (sound simply stays off).

\echo 'design rows with sound (before):'
SELECT count(*) FROM greeting_content
 WHERE type = 'design' AND text_value IS NOT NULL
   AND text_value ~ '^\s*\{' AND (text_value::jsonb) ? 'sound';

UPDATE greeting_content
   SET text_value = ((text_value::jsonb) - 'sound')::text,
       updated_at = now()
 WHERE type = 'design' AND text_value IS NOT NULL
   AND text_value ~ '^\s*\{' AND (text_value::jsonb) ? 'sound'
   AND length(((text_value::jsonb) - 'sound')::text) <= 4000;  -- parseStoredDesign's cap

\echo 'design rows with sound (after, must be 0):'
SELECT count(*) FROM greeting_content
 WHERE type = 'design' AND text_value IS NOT NULL
   AND text_value ~ '^\s*\{' AND (text_value::jsonb) ? 'sound';

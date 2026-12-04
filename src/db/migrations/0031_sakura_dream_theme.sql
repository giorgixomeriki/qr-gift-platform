-- Sakura Dream: an eighth greeting world (docs/design/SAKURA-DREAM.md).
-- Data only, no schema change — the same shape as 0021 (Luxury Vintage).
-- greetings.theme_id references themes.id and the app resolves a world by
-- themes.key (src/lib/greetings/content.ts), so the world needs its row.
-- Idempotent: re-running, or a seed that already added it, changes nothing.
INSERT INTO "themes" ("key", "name", "config", "active")
VALUES ('sakura-dream', 'Sakura Dream', '{"palette": "sakura-dusk", "reveal": "envelope"}'::jsonb, true)
ON CONFLICT ("key") DO NOTHING;

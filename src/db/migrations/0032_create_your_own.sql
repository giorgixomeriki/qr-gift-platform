-- Create Your Own (შექმენი თავად): a ninth greeting world the sender designs
-- (docs/design/CREATE-YOUR-OWN.md). Data only, no schema change — the same
-- shape as 0021/0031 (a themes row) and 0022 (content_types rows):
--   * themes 'create-your-own': greetings.theme_id needs the row.
--   * content_types 'design': the sender's design document, stored in
--     greeting_content.text_value (validated JSON, lib/designs/custom-design.ts).
--   * content_types 'backdrop': the design's uploaded background photo, a
--     private Storage object exactly like the photos (signed per view).
-- greeting_content's RLS is per greeting, not per type, so the existing
-- policies (DRAFT edit context; public read only when open) already cover
-- the new rows. Idempotent.
INSERT INTO "themes" ("key", "name", "config", "active")
VALUES ('create-your-own', 'Create Your Own', '{"palette": "custom", "reveal": "envelope"}'::jsonb, true)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "content_types" ("key", "category", "active")
VALUES ('design', 'design', true), ('backdrop', 'media', true)
ON CONFLICT ("key") DO NOTHING;

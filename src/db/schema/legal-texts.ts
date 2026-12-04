import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, check } from "drizzle-orm/pg-core";

/**
 * Evidence store for legal wording (migrations/0036_legal_text_versions):
 * the exact text of every checkout consent version and every published
 * Terms / Privacy / Delivery-and-refunds version, keyed by the SHA-256 of its
 * UTF-8 bytes. The database checks the hash against the content, and refuses
 * UPDATE, DELETE and TRUNCATE for every role: a recorded version can never
 * change or disappear. The app only ever adds versions (INSERT … ON CONFLICT
 * DO NOTHING), next to the consent row that cites them (lib/legal/versions.ts).
 */
export const legalTexts = pgTable(
  "legal_texts",
  {
    sha256: text("sha256").primaryKey(),
    kind: text("kind").notNull(),
    locale: text("locale").notNull(),
    content: text("content").notNull(),
    firstRecordedAt: timestamp("first_recorded_at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => [
    check("legal_texts_kind", sql`${table.kind} in ('consent', 'terms', 'privacy', 'refunds')`),
    check("legal_texts_locale", sql`${table.locale} in ('ka', 'en')`),
    check("legal_texts_sha256_format", sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
    check("legal_texts_sha256_matches_content", sql`${table.sha256} = encode(sha256(convert_to(${table.content}, 'UTF8')), 'hex')`),
  ],
);

export type LegalTextRow = typeof legalTexts.$inferSelect;

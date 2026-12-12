/**
 * Applies pending migrations only up to and including <tag> (e.g.
 * 0038_physical_draft_expiry), for releases whose second migration must wait
 * until the new code is live (0039_draft_edit_session_fence).
 *
 *   MIGRATIONS_DATABASE_URL=... node ./node_modules/.bin/tsx scripts/ops/migrate-until.ts <tag>
 *
 * Copies src/db/migrations to a private temp folder with the journal cut after
 * <tag> and runs the normal drizzle migrator on it. The SQL files are the same
 * bytes, so the ledger hashes match a later full `db:migrate`.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const tag = process.argv[2];
  const url = process.env.MIGRATIONS_DATABASE_URL;
  if (!tag || !/^\d{4}_[a-z0-9_]+$/.test(tag)) throw new Error("usage: migrate-until.ts <tag>");
  if (!url) throw new Error("MIGRATIONS_DATABASE_URL is required");
  const dir = mkdtempSync(join(tmpdir(), "migrate-until-"));
  try {
    cpSync("./src/db/migrations", dir, { recursive: true });
    const journalPath = join(dir, "meta/_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: { tag: string }[] };
    const at = journal.entries.findIndex((e) => e.tag === tag);
    if (at < 0) throw new Error(`tag not in journal: ${tag}`);
    journal.entries = journal.entries.slice(0, at + 1);
    writeFileSync(journalPath, JSON.stringify(journal, null, 2));
    const sql = postgres(url, { max: 1 });
    await migrate(drizzle(sql), { migrationsFolder: dir });
    const [last] = await sql`select count(*)::int as n, max(created_at)::text as max from drizzle.__drizzle_migrations`;
    await sql.end();
    console.log(`Migrations applied up to ${tag}. Ledger ${last!.n}, max ${last!.max}.`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

-- Rollback of migrations/0036_legal_text_versions.sql. Owner approval only.
--
-- Code rollback does NOT need this: the code before 0036 (f8054a2) writes
-- consent rows without the new columns (all NULL, allowed) and its consent
-- hash is one of the backfilled versions, so it runs unchanged on the 0036
-- schema. Use this only if the schema itself must go.
--
-- Evidence first: this script REFUSES to run once any consent row cites
-- document hashes (consents given under 0036), because dropping legal_texts
-- would destroy the only copy of the texts those buyers accepted. In that case
-- keep the schema (roll back code only). Before running in any case:
--   pg_dump --data-only -t legal_texts -t checkout_consents > legal-evidence-<date>.sql
-- The triggers block DELETE/TRUNCATE, not DROP TABLE; this script is the only
-- intended way to remove the table.
begin;

do $$
begin
  if exists (select 1 from checkout_consents where legal_version is not null) then
    raise exception 'rollback-0036 refused: % consent row(s) cite legal_texts documents; roll back code only',
      (select count(*) from checkout_consents where legal_version is not null);
  end if;
end
$$;

alter table checkout_consents drop constraint if exists checkout_consents_consent_text_fk;
alter table checkout_consents drop constraint if exists checkout_consents_documents_complete;
alter table checkout_consents drop constraint if exists checkout_consents_legal_version;
alter table checkout_consents
  drop column if exists refunds_sha256,
  drop column if exists privacy_sha256,
  drop column if exists terms_sha256,
  drop column if exists legal_version;

drop table if exists legal_texts;
drop function if exists legal_texts_immutable();

-- The migrator's ledger: forget 0036 so a later deploy can apply it again.
delete from drizzle.__drizzle_migrations where created_at = 1796284800000;

commit;

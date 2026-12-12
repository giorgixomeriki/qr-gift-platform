-- Read-only checks right after 0036 is applied in production (G4). Every line must read as noted.
begin read only;
select 'ledger rows (expect 37) = ' || count(*) from drizzle.__drizzle_migrations;
select 'consent texts backfilled (expect 6) = ' || count(*) from legal_texts where kind = 'consent';
select 'hash = sha256(content) for all (expect true) = ' || bool_and(sha256 = encode(sha256(convert_to(content, 'UTF8')), 'hex')) from legal_texts;
select 'consent FK validated (expect true) = ' || convalidated from pg_constraint where conname = 'checkout_consents_consent_text_fk';
select 'orphan consent hashes (expect 0) = ' || count(*) from checkout_consents c where not exists (select 1 from legal_texts t where t.sha256 = c.consent_text_sha256);
select 'app_runtime privileges (expect INSERT,SELECT) = ' || string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants where table_name = 'legal_texts' and grantee = 'app_runtime';
select 'API role privileges (expect none) = ' || coalesce(string_agg(grantee || ':' || privilege_type, ','), 'none') from information_schema.role_table_grants where table_name = 'legal_texts' and grantee in ('anon', 'authenticated', 'service_role');
select 'immutability triggers (expect 2) = ' || count(*) from pg_trigger where tgrelid = 'legal_texts'::regclass and not tgisinternal;
select 'existing consent rows unchanged (expect 1, all document hashes null) = ' || count(*) || ', with documents = ' || count(legal_version) from checkout_consents;
rollback;

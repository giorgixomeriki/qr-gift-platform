-- 0036: immutable legal text versions + document hashes on checkout consent.
--
-- Why (legal review 2026-12-04, R2/R3): checkout_consents kept only the
-- SHA-256 of the checkbox sentences, and the purchase confirmation could show
-- those sentences only while they matched the CURRENT copy; any wording change
-- would have blanked the evidence on every earlier confirmation. The Terms,
-- Privacy and Delivery/Refunds documents themselves had no hash at all, only
-- the effective date.
--
-- legal_texts is the evidence store: the exact text of every consent version
-- and every published policy version, keyed by the SHA-256 of its UTF-8 bytes.
-- The hash is checked by the database (a row can only exist if its content
-- hashes to its key), and rows can never change or disappear: UPDATE, DELETE
-- and TRUNCATE raise an error for every role, and app_runtime has no grant for
-- them either. The app adds new versions with INSERT … ON CONFLICT DO NOTHING
-- in the same transaction as the consent row (lib/payments/checkout.ts).
--
-- checkout_consents gains the hashes of the three documents shown to the buyer
-- (in the buyer's language) and legal_version, the hash of the whole package
-- (all policies and consent texts, both languages). Existing rows keep NULL
-- there: their documents were not hashed at the time and nothing is invented
-- for them; their consent sentences are recovered exactly from git history
-- below (every version since checkout consent existed, both languages).
-- checkout_consents stays append-only (0023).

create table legal_texts (
  sha256 text primary key,
  kind text not null,
  locale text not null,
  content text not null,
  first_recorded_at timestamptz not null default now(),
  constraint legal_texts_kind check (kind in ('consent', 'terms', 'privacy', 'refunds')),
  constraint legal_texts_locale check (locale in ('ka', 'en')),
  constraint legal_texts_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint legal_texts_sha256_matches_content check (sha256 = encode(sha256(convert_to(content, 'UTF8')), 'hex'))
);

create function legal_texts_immutable() returns trigger language plpgsql as $fn$
begin
  raise exception 'legal_texts is append-only: % refused', tg_op;
end
$fn$;

create trigger legal_texts_no_update_delete before update or delete on legal_texts
  for each row execute function legal_texts_immutable();
create trigger legal_texts_no_truncate before truncate on legal_texts
  for each statement execute function legal_texts_immutable();

alter table legal_texts enable row level security;
-- Never reachable through the Supabase Data API (public launch audit SEC-02): whatever the creating role's
-- default privileges hand out, the API roles get nothing.
revoke all on legal_texts from anon, authenticated, service_role;
revoke all on legal_texts from app_runtime;
grant select, insert on legal_texts to app_runtime;
-- Policy texts are public; any app path may read them and add a new version
-- (the content check above makes a wrong hash impossible).
create policy legal_texts_select on legal_texts for select to app_runtime using (true);
create policy legal_texts_insert on legal_texts for insert to app_runtime with check (true);

-- Every consent text version that ever existed (git history of
-- messages/{ka,en}.json + lib/payments/checkout.ts up to f8054a2).
insert into legal_texts (sha256, kind, locale, content)
select encode(sha256(convert_to(content, 'UTF8')), 'hex'), kind, locale, content
from (values
  ('consent', 'en', $legal$I agree to the Terms and Conditions and the Delivery and Refunds policy, and I have read the Privacy Policy.$legal$),
  ('consent', 'ka', $legal$ვეთანხმები წესებსა და პირობებს და მიწოდებისა და თანხის დაბრუნების პოლიტიკას, ასევე გავეცანი კონფიდენციალურობის პოლიტიკას.$legal$),
  ('consent', 'en', $legal$I agree to the Terms and Conditions and the Delivery and Refunds policy, and I have read the Privacy Policy.
I ask for my greeting to be activated immediately after payment, and I understand that once it is activated I lose my right to withdraw from the contract.$legal$),
  ('consent', 'ka', $legal$ვეთანხმები წესებსა და პირობებს და მიწოდებისა და თანხის დაბრუნების პოლიტიკას, ასევე გავეცანი კონფიდენციალურობის პოლიტიკას.
ვითხოვ, რომ მილოცვა გადახდისთანავე გააქტიურდეს, და ვადასტურებ, რომ გააქტიურების შემდეგ ხელშეკრულებიდან გასვლის უფლებას ვკარგავ.$legal$),
  ('consent', 'en', $legal$I agree to the Terms and Conditions and the Delivery and Refunds policy, and I have read the Privacy Policy.
I ask for performance to start immediately after payment by activating my greeting on the card, even if I chose a later opening time for the recipient, and I understand that I thereby lose my right to withdraw from the contract.$legal$),
  ('consent', 'ka', $legal$ვეთანხმები წესებსა და პირობებს და მიწოდებისა და თანხის დაბრუნების პოლიტიკას, ასევე გავეცანი კონფიდენციალურობის პოლიტიკას.
ვითხოვ, რომ ხელშეკრულების შესრულება გადახდისთანავე დაიწყოს — მილოცვის ბარათზე გააქტიურებით, მაშინაც, თუ ადრესატისთვის გახსნის უფრო გვიანი დრო ავირჩიე — და ვიცი, რომ ამით ვკარგავ ხელშეკრულებაზე უარის თქმის უფლებას.$legal$)
) as v(kind, locale, content)
on conflict (sha256) do nothing;

alter table checkout_consents
  add column legal_version text,
  add column terms_sha256 text references legal_texts(sha256) on delete restrict,
  add column privacy_sha256 text references legal_texts(sha256) on delete restrict,
  add column refunds_sha256 text references legal_texts(sha256) on delete restrict,
  add constraint checkout_consents_legal_version check (legal_version is null or legal_version ~ '^[0-9a-f]{64}$'),
  -- New rows record the full set or nothing (old rows: nothing).
  add constraint checkout_consents_documents_complete check (
    (legal_version is null and terms_sha256 is null and privacy_sha256 is null and refunds_sha256 is null)
    or (legal_version is not null and terms_sha256 is not null and privacy_sha256 is not null and refunds_sha256 is not null)
  );

-- The consent sentences of every row must exist as text. NOT VALID first so an
-- unknown historical hash cannot fail the deploy; VALIDATE then proves that
-- every existing row is covered (it fails loudly, inside this migration, if not).
alter table checkout_consents
  add constraint checkout_consents_consent_text_fk foreign key (consent_text_sha256) references legal_texts(sha256) on delete restrict not valid;
alter table checkout_consents validate constraint checkout_consents_consent_text_fk;

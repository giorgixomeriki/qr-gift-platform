-- Rollback of 0041_admin_partner_deletion. Redeploy the previous app build FIRST
-- (the new code reads partners.deleted_at / qr_codes.deleted_at).
-- Refuses once any partner has been deleted: from then on the soft-deleted
-- rows and retired tokens are the only record of what was removed.
begin;
do $$
begin
  if exists (select 1 from partners where deleted_at is not null) or exists (select 1 from retired_qr_tokens) then
    raise exception 'a partner has already been deleted; 0041 cannot be rolled back';
  end if;
end $$;
drop function if exists app_admin_delete_partner(uuid, integer, integer);
drop function if exists app_admin_partner_deletion_preview(uuid);
drop function if exists app_partner_deletion_plan(uuid);
drop trigger if exists trg_qr_codes_token_not_retired on qr_codes;
drop trigger if exists trg_qr_codes_deleted on qr_codes;
drop trigger if exists trg_partners_deleted on partners;
drop trigger if exists trg_partner_members_not_deleted on partner_members;
drop trigger if exists trg_partner_invitations_not_deleted on partner_invitations;
drop trigger if exists trg_qr_batches_not_deleted on qr_batches;
drop trigger if exists trg_partner_locations_not_deleted on partner_locations;
drop function if exists enforce_qr_token_not_retired();
drop function if exists enforce_qr_code_deleted();
drop function if exists enforce_partner_deleted();
drop function if exists enforce_partner_not_deleted();
drop table if exists retired_qr_tokens;
drop function if exists app_qr_token_sha256(text);
alter table partners drop constraint if exists partners_deleted_suspended;
alter table partners drop column if exists deleted_at;
alter table partners drop column if exists deleted_by;
alter table qr_codes drop column if exists deleted_at;
delete from drizzle.__drizzle_migrations where created_at = 1796716800000;
commit;

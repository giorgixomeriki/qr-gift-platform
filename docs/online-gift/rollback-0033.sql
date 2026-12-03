-- Rollback of migrations/0033_online_digital_gifts.sql.
--
-- Normally NOT needed: 0033 is additive and backward compatible, so the
-- previous application release runs unchanged on a 0033 database (the new
-- columns default to PHYSICAL_PARTNER; nothing old reads them). To switch
-- the feature off, unset ONLINE_GIFT_ENABLED (no new online gifts) and/or
-- suspend the house partner (database-level stop for creation + checkout).
--
-- Run this ONLY if no direct online QR was ever created. It refuses otherwise:
-- online gifts are customer purchases and their rows must never be dropped.
--   psql -1 -v ON_ERROR_STOP=1 "$MIGRATIONS_DATABASE_URL" -f rollback-0033.sql

do $$
begin
  if exists (select 1 from qr_codes where channel <> 'PHYSICAL_PARTNER')
     or exists (select 1 from qr_batches where channel <> 'PHYSICAL_PARTNER') then
    raise exception 'rollback-0033 refused: direct online QRs exist';
  end if;
  if exists (select 1 from orders o join partners p on p.id = o.partner_id where p.is_direct_online)
     or exists (select 1 from prices pr join partners p on p.id = pr.partner_id where p.is_direct_online) then
    raise exception 'rollback-0033 refused: the house partner has orders or prices';
  end if;
end $$;

drop function if exists app_create_direct_online_qr(text);
drop trigger if exists trg_qr_handover_items_physical_only on qr_handover_items;
drop trigger if exists trg_qr_handovers_physical_only on qr_handovers;
drop function if exists enforce_handover_physical_only();
drop trigger if exists trg_qr_codes_channel on qr_codes;
drop trigger if exists trg_qr_batches_channel on qr_batches;
drop function if exists enforce_qr_channel();
drop trigger if exists trg_partner_invitations_no_direct_online on partner_invitations;
drop trigger if exists trg_partner_members_no_direct_online on partner_members;
drop function if exists enforce_no_direct_online_login();
drop trigger if exists trg_partners_direct_online_flag on partners;
drop function if exists enforce_partner_direct_online_flag();

-- The house row only ever has analytics/audit rows from creation attempts (none, given the checks above).
delete from partners where is_direct_online;
alter table partners drop constraint if exists partners_direct_online_house;
drop index if exists partners_one_direct_online;
alter table partners drop column if exists is_direct_online;

drop index if exists qr_codes_direct_online_created_idx;
alter table qr_codes drop column if exists channel;
alter table qr_batches drop column if exists channel;
drop type if exists qr_channel;

delete from drizzle.__drizzle_migrations where created_at = 1796025600000;

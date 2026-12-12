-- =============================================================================
-- P0 hotfix (2026-12-10): central stock is permanently OPERATIONAL.
--
-- 0026 made the central-stock partner always SUSPENDED
-- (partners_central_stock_dormant). Every AVAILABLE/DRAFT card of a suspended
-- partner resolves as "blocked" on /g/{token} (lib/qr/resolve-state.ts,
-- app_partner_is_active() in RLS, claim and order policies). So every printed
-- card still in central stock showed "This card is unavailable". The 200 cards
-- already at the print shop are central stock.
--
-- New rule: a customer can start and buy a central-stock card like any other
-- card, at 0 % commission (all revenue stays with QR STARR). After an admin
-- handover the card belongs to the receiving partner, and its orders snapshot
-- that partner's commission (lib/payments/pricing.ts). Handovers still move only
-- pristine cards (0026/0027 unchanged).
--
-- What this migration does, and nothing else:
--   1. Replaces partners_central_stock_dormant with
--      partners_central_stock_operational: the central stock is always ACTIVE,
--      always 0 % commission and never soft-deleted. Together with 0041's
--      partners_deleted_suspended, it can be neither suspended nor deleted.
--   2. Sets the existing central-stock row to ACTIVE.
--   3. A trigger refuses a hard DELETE of the central-stock row. It also
--      refuses clearing its is_central_stock flag, so the protection can't be
--      sidestepped.
--   4. One SYSTEM audit row records the change.
--
-- No QR code, token, batch, greeting, order, payment, price or ledger row is
-- touched. Rollback: docs/partners/rollback-0043.sql.
-- =============================================================================

alter table partners drop constraint partners_central_stock_dormant;
--> statement-breakpoint
update partners set status = 'ACTIVE', updated_at = now()
 where is_central_stock and status <> 'ACTIVE' and deleted_at is null;
--> statement-breakpoint
alter table partners add constraint partners_central_stock_operational
  check (not is_central_stock or (status = 'ACTIVE' and commission_rate_bps = 0 and deleted_at is null));
--> statement-breakpoint
create or replace function enforce_central_stock_permanent() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.is_central_stock then
      raise exception 'partners.% is central stock and cannot be deleted', old.id
        using errcode = 'check_violation';
    end if;
    return old;
  end if;
  if old.is_central_stock and not new.is_central_stock then
    raise exception 'partners.% is central stock: the flag cannot be cleared', old.id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
create trigger trg_partners_central_stock_permanent
  before update of is_central_stock or delete on partners
  for each row execute function enforce_central_stock_permanent();
--> statement-breakpoint
revoke execute on function enforce_central_stock_permanent() from public;
--> statement-breakpoint
insert into audit_logs (actor_type, actor_id, action, target_type, target_id, metadata)
select 'SYSTEM', null, 'CENTRAL_STOCK_OPERATIONAL', 'partner', p.id,
       jsonb_build_object('migration', '0043', 'status', 'ACTIVE', 'commissionRateBps', p.commission_rate_bps)
  from partners p where p.is_central_stock;

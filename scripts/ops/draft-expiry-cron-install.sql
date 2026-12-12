-- Supabase Cron: sweep abandoned physical-card drafts + their media every minute
-- (GET /api/cron/draft-expiry, docs/drafts/PHYSICAL_DRAFT_EXPIRY.md).
-- NOT a Drizzle migration: run by hand, once, against production, owner-approved.
-- Idempotent. Contains no secret. Requires the payment-reconcile scheduler
-- (scripts/ops/reconcile-cron-install.sql on the BOG release branch) to be
-- installed first: it reuses private.reconcile_target (production pin) and the
-- Vault secret payments_reconcile_cron_secret (= Render CRON_SECRET, which this
-- endpoint also checks). The payment jobs are not changed.
--
--   psql "$MIGRATIONS_DATABASE_URL" -f scripts/ops/draft-expiry-cron-install.sql
--
-- Safety: fixed path, no parameters; never calls from a restored/copied database
-- (system_identifier + database name pin); no bearer → no call; one run at a
-- time (pg_cron) and single-flight in the endpoint (409); the database
-- functions decide every expiry (pending payments, paid/active/refunded,
-- uploads, recent activity are never reset). Its own history is kept 1 day.
\set ON_ERROR_STOP on
begin;

do $$
begin
  if to_regclass('private.reconcile_target') is null then
    raise exception 'install the payment-reconcile scheduler first (private.reconcile_target missing)';
  end if;
end
$$;

create or replace function private.draft_expiry_call()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.reconcile_target;
  bearer text;
begin
  select * into t from private.reconcile_target where id;
  if t is null or not t.enabled then
    return null;
  end if;
  if t.system_identifier <> (select c.system_identifier from pg_control_system() c)
     or t.database_name <> current_database() then
    return null; -- restored or copied database: never call production
  end if;
  select s.decrypted_secret into bearer from vault.decrypted_secrets s where s.name = 'payments_reconcile_cron_secret';
  if bearer is null or length(bearer) < 32 then
    return null; -- no (usable) secret here: never send an empty bearer
  end if;
  return net.http_get(
    url := t.base_url || '/api/cron/draft-expiry',
    headers := jsonb_build_object('Authorization', 'Bearer ' || bearer),
    timeout_milliseconds := 50000
  );
end
$$;
revoke all on function private.draft_expiry_call() from public, anon, authenticated;

select cron.schedule('draft-expiry', '* * * * *', $job$select private.draft_expiry_call()$job$);
select cron.schedule('draft-expiry-history-trim', '23 * * * *',
  $job$delete from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'draft-expiry') and end_time < now() - interval '1 day'$job$);
commit;

select jobname, schedule, active from cron.job order by jobid;

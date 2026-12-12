-- Removes only the draft-expiry jobs and function (the payment-reconcile jobs stay).
-- Expiry still happens on every scan / start / edit and on dashboard loads.
\set ON_ERROR_STOP on
begin;
select cron.unschedule(jobid) from cron.job where jobname in ('draft-expiry', 'draft-expiry-history-trim');
drop function if exists private.draft_expiry_call();
commit;
select jobname, schedule, active from cron.job order by jobid;

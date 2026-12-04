-- 0035: a recorded marketplace receipt is permanent (0034 design: canceled or
-- refunded, never removed). 0034 granted app_runtime SELECT/INSERT/UPDATE
-- only, but in production the postgres role's default privileges in schema
-- public also hand app_runtime DELETE on every new table. RLS already refused
-- it (no DELETE policy), so no row could be removed; this makes the grant
-- match the design. Idempotent; data untouched.
revoke delete on marketplace_orders from app_runtime;

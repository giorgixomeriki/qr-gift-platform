import "server-only";
import { createPublicKey } from "node:crypto";
import { z } from "zod";
import {
  appUrlProblems,
  bogUrlProblems,
  clientIpConfigProblems,
  databaseUrlProblems,
  isHostedEnvironment,
  partnerAuthConfigProblems,
  partnerMapMockProblems,
  supabaseUrlProblems,
} from "./env-guards";
import { publishableKeyProblems, resolvePublishableKey, resolveSecretKey, secretKeyProblems, type KeySource } from "./supabase/keys";
import { MAX_PRICE_MINOR, MIN_PRICE_MINOR } from "./payments/split";

/**
 * Single validated source of truth for SERVER-SIDE environment variables,
 * including secrets. The "server-only" import makes Next.js fail the build if
 * any client component ever imports this module. Client components that need
 * a NEXT_PUBLIC_* value must import from lib/env.public.ts instead.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Runtime app connection — a restricted, non-superuser Postgres role that RLS
  // policies actually apply to. Never the Supabase/postgres superuser role.
  DATABASE_URL: z.string().min(1),

  // Superuser connection used ONLY by drizzle-kit migrations (schema DDL, role
  // creation, policy creation). Never imported by application runtime code.
  MIGRATIONS_DATABASE_URL: z.string().min(1).optional(),

  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  // Supabase API keys: the new publishable/secret pair, or (temporarily) the
  // legacy anon/service_role JWTs. Resolved into SUPABASE_PUBLISHABLE_KEY /
  // SUPABASE_SECRET_KEY below (lib/supabase/keys.ts); read those, never these.
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  // Server-only. Bypasses RLS — used exclusively for Auth admin lookups and
  // signed Storage URL issuance after the app has already validated ownership
  // in code. Never sent to the client.
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default("greeting-media"),

  // HMAC key for hashing sender edit tokens before they're stored. See
  // lib/security/edit-token.ts.
  EDIT_TOKEN_SECRET: z.string().min(16),

  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),

  // Which PaymentProvider to construct (lib/payments/provider-factory.ts).
  // "TEST" is refused at startup when NODE_ENV=production — see that file.
  // "BOG" is the Bank of Georgia Payment Manager adapter
  // (providers/bog-provider.ts): orders, signed callbacks verified against a
  // fresh receipt, and refunds (only when BOG_REFUNDS_ENABLED=true). Selecting
  // it requires every BOG_* setting below (checked at startup).
  PAYMENTS_PROVIDER: z.enum(["TEST", "BOG"]).default("TEST"),

  // The TEST provider only works when this is explicitly "true" — selecting
  // PAYMENTS_PROVIDER=TEST (or inheriting its default) is not enough on its
  // own, so a deployment can't end up with fake payments by accident. Still
  // refused outright when NODE_ENV=production (provider-factory.ts).
  ALLOW_TEST_PAYMENTS: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // Shared secret that signs TEST webhook calls (HMAC-SHA256 of the raw body,
  // hex, in the x-test-webhook-signature header — see test-provider.ts).
  // Unset = the TEST webhook endpoint does not exist (404). The in-app
  // "simulate payment" button does not use the webhook and doesn't need it.
  TEST_PAYMENTS_WEBHOOK_SECRET: z.string().min(32).optional(),

  // Real-provider credentials — all optional at the schema level (TEST mode
  // needs none of them), but superRefine below requires every one of them
  // the instant PAYMENTS_PROVIDER=BOG, so a half-configured real provider
  // fails at startup with a specific message rather than at first checkout
  // attempt, and never silently behaves like TEST.
  BOG_CLIENT_ID: z.string().min(1).optional(),
  BOG_CLIENT_SECRET: z.string().min(1).optional(),
  BOG_API_BASE_URL: z.string().url().optional(),
  // OAuth2 token endpoint (BOG docs: Authentication Method).
  BOG_OAUTH_TOKEN_URL: z.string().url().default("https://oauth2.bog.ge/auth/realms/bog/protocol/openid-connect/token"),
  // BOG's callback-signing PUBLIC key (PEM; "\n" escapes accepted). Public by
  // nature — pinned through config so a key rotation needs no code change.
  BOG_WEBHOOK_SIGNING_KEY: z.string().min(1).optional(),

  // Kill switch for real-money checkout. While false, a non-TEST provider
  // opens no order and makes no provider call (lib/payments/checkout-gate.ts).
  // Turning it on in production is an explicit owner approval.
  CHECKOUT_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // Owner pilot (M1): real-money checkout for these QR codes only (comma-
  // separated qr_codes.id UUIDs, at most 3) while CHECKOUT_ENABLED stays
  // false for everyone else. Ignored for the TEST provider and while the
  // policies are not in effect (lib/payments/checkout-gate.ts). Unset after
  // the pilot.
  CHECKOUT_PILOT_QR_IDS: z
    .string()
    .optional()
    .transform((value) => (value ?? "").split(",").map((id) => id.trim().toLowerCase()).filter(Boolean))
    .refine((ids) => ids.length <= 3 && ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)), {
      message: "CHECKOUT_PILOT_QR_IDS: up to 3 comma-separated QR code UUIDs",
    }),

  // Owner pilot price (M1 at 1.00 GEL): the activation price, in tetri, for
  // the ONE card in CHECKOUT_PILOT_QR_IDS, while CHECKOUT_ENABLED=false. It
  // never touches the prices table (the public price stays as configured)
  // and applies to no other card (lib/payments/pilot-price.ts). Unset after
  // the pilot.
  CHECKOUT_PILOT_PRICE_MINOR: z
    .string()
    .optional()
    .transform((value) => (value === undefined || value.trim() === "" ? null : value.trim()))
    .refine((value) => value === null || /^[1-9][0-9]{0,6}$/.test(value), {
      message: "CHECKOUT_PILOT_PRICE_MINOR: a whole number of tetri (e.g. 100 = 1.00 GEL)",
    })
    .transform((value) => (value === null ? null : Number(value)))
    .refine((value) => value === null || (value >= MIN_PRICE_MINOR && value <= MAX_PRICE_MINOR), {
      message: `CHECKOUT_PILOT_PRICE_MINOR: between ${MIN_PRICE_MINOR} and ${MAX_PRICE_MINOR} tetri`,
    }),

  // BOG refunds are implemented and off by default: while false,
  // refundPayment sends nothing and refunds stay queued for a person
  // (REFUND_REQUIRED / anomalies).
  BOG_REFUNDS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // Temporary admin MFA pause (docs/security/ADMIN_MFA_TEMPORARY_PAUSE.md).
  // Unset = MFA required (the default). Parsed per request by
  // readAdminMfaPause, which fails closed on anything malformed, so a typo
  // here never stops the app from starting and never opens access.
  ADMIN_MFA_PAUSE_USER_ID: z.string().optional(),
  ADMIN_MFA_PAUSE_UNTIL: z.string().optional(),

  // Scheduled payment reconciliation (/api/cron/payments-reconcile). Both
  // must be set for the endpoint to exist: the bearer secret a scheduler
  // (Vercel Cron) sends, and the admin_users.user_id the job acts as (the
  // reconciliation report and refund bookkeeping run in an admin context).
  CRON_SECRET: z.string().min(32).optional(),
  RECONCILE_ADMIN_USER_ID: z.string().uuid().optional(),
  // Optional: where reconciliation alerts are POSTed (docs/ops/PAYMENT_RECONCILIATION_RUNBOOK.md).
  // Treat it as a secret. Unset: alerts go to the structured log only.
  PAYMENT_ALERT_WEBHOOK_URL: z.string().url().optional(),

  // Optional Telegram operations alerts (lib/ops/telegram.ts, docs/ops/PAYMENT_MONITORING.md).
  // Both must be set to send; either missing = alerts go to the structured log only.
  // The bot token is a credential (it is part of the API URL): never log it.
  TELEGRAM_BOT_TOKEN: z
    .string()
    .regex(/^[0-9]{5,16}:[A-Za-z0-9_-]{30,64}$/, "TELEGRAM_BOT_TOKEN: the token BotFather gives (<digits>:<key>)")
    .optional(),
  TELEGRAM_ALERT_CHAT_ID: z.string().regex(/^-?[0-9]{3,20}$/, "TELEGRAM_ALERT_CHAT_ID: a numeric chat id").optional(),
  // Test hook only (a local sink). Production leaves it unset.
  TELEGRAM_API_BASE_URL: z.string().url().default("https://api.telegram.org"),
  // Optional dead-man switch (e.g. a free healthchecks.io check): pinged after every
  // reconciliation run (`/fail` on a failed run), so a scheduler or app that stops
  // running raises an alert from outside this app. Treat it as a secret.
  RECONCILE_HEALTHCHECK_URL: z.string().url().optional(),
  // Daily financial report (lib/payments/daily-report.ts), sent by the first
  // reconciliation run in this UTC hour (default 5 = 09:17 Tbilisi).
  PAYMENT_DAILY_REPORT_UTC_HOUR: z.coerce.number().int().min(0).max(23).default(5),
  // BOG acquiring limits (GEL, tetri), for the report's usage lines and the
  // 80% warning. From BOG's written terms of 2026-12-04; change here, not in code.
  BOG_LIMIT_DAILY_MINOR: z.coerce.number().int().positive().default(100_000),
  BOG_LIMIT_MONTHLY_MINOR: z.coerce.number().int().positive().default(500_000),
  BOG_LIMIT_TRANSACTION_MINOR: z.coerce.number().int().positive().default(50_000),

  // Staging-only ownership fence (lib/payments/scope.ts). When set, this
  // deployment contacts the payment provider (create, verify, refund) and
  // reconciles ONLY for orders owned by this partner; anything else is
  // refused before any provider call or database write. For the real-money
  // BOG staging run on a database that also holds simulator orders. Unset in
  // production (no fence).
  PAYMENTS_SCOPE_PARTNER_ID: z.string().uuid().optional(),

  // Where the trusted proxy puts the caller's IP (lib/rate-limit/client-ip.ts).
  // Format-checked, and required outside Vercel, by clientIpConfigProblems
  // (blank counts as unset).
  CLIENT_IP_HEADER: z.string().optional(),
  TRUSTED_PROXY_COUNT: z.string().optional(),
  // "true" exposes /api/ops/client-ip for verifying the two settings above on
  // a new host. Turn it off again once verified.
  CLIENT_IP_DIAGNOSTICS: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // ---- Partner login access (lib/partners/login-access.ts, migrations/0023)
  // How partner activation / password-reset links are emailed. Unset = email
  // invitations are unavailable (the admin UI says so). "resend" sends
  // through the Resend HTTP API. "log" writes the message to the server log
  // (and PARTNER_EMAIL_LOG_FILE) for local development only; a hosted
  // deployment refuses it.
  PARTNER_EMAIL_TRANSPORT: z.enum(["resend", "log"]).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  // Verified sender, e.g. "QR STARR <partners@qrapp.ge>".
  PARTNER_EMAIL_FROM: z.string().min(3).optional(),
  // Customer notifications (lib/greetings/sender-email.ts) have their own
  // address; without it they stay off rather than use the partner one.
  SENDER_EMAIL_FROM: z.string().min(3).optional(),
  PARTNER_EMAIL_LOG_FILE: z.string().min(1).optional(),
  // Hours an emailed activation / reset link stays valid (1-168).
  PARTNER_INVITE_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(72),

  // Abandoned physical-card drafts (lib/greetings/draft-session.ts, migrations/0038).
  // A printed card's draft with no meaningful edit for DRAFT_IDLE_TIMEOUT_SECONDS
  // is erased and the card returns to AVAILABLE. On by default; "0" turns the
  // expiry off (the stale-session protection stays on). The database clamps
  // every value to 60 s .. 24 h whatever is set here.
  PHYSICAL_DRAFT_EXPIRY_ENABLED: z.enum(["0", "1"]).default("1"),
  DRAFT_IDLE_TIMEOUT_SECONDS: z.coerce.number().int().min(60).max(86_400).default(300),
  // A media upload started within this window keeps the draft (slow phone, 50 MB video).
  DRAFT_UPLOAD_GRACE_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  // After a payment attempt the draft is kept this long, even once it failed, so
  // a buyer back from the bank can pay again.
  DRAFT_PAYMENT_GRACE_SECONDS: z.coerce.number().int().min(60).max(86_400).default(1800),
  // SMS one-time-code sign-in for partners. Off by default. The code is sent
  // and checked by Supabase Auth through the SMS provider configured in the
  // Supabase project; this app never generates or sees an OTP. Turning it on
  // in a hosted deployment also requires PARTNER_SMS_PROVIDER, the owner's
  // statement of which real provider Supabase uses.
  PARTNER_PHONE_AUTH_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  PARTNER_SMS_PROVIDER: z.enum(["twilio", "twilio_verify", "vonage", "messagebird", "textlocal", "send_sms_hook"]).optional(),
  // Partner-side team management (inviting staff logins). Off: one partner =
  // one login. Existing extra members are kept and still work.
  PARTNER_TEAM_MEMBERS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

type RawEnv = z.infer<typeof envSchema>;
type LegacyKeyVars = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" | "NEXT_PUBLIC_SUPABASE_ANON_KEY" | "SUPABASE_SECRET_KEY" | "SUPABASE_SERVICE_ROLE_KEY";
export type Env = Omit<RawEnv, LegacyKeyVars> & {
  /** Low-privilege key: browser and session clients. */
  SUPABASE_PUBLISHABLE_KEY: string;
  /** Elevated key (bypasses RLS). Server-only. */
  SUPABASE_SECRET_KEY: string;
  /** "legacy" while the anon/service_role fallback is in use (ops:preflight reports it). */
  SUPABASE_KEY_SOURCE: { publishable: KeySource; secret: KeySource };
};

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables — see log above.");
  }

  const data = parsed.data;

  // Deployment-safety checks (lib/env-guards.ts). "Hosted" means a real
  // deployment on Vercel, Render or an APP_HOSTED=true platform (build or
  // runtime), never a dev machine.
  const production = data.NODE_ENV === "production";
  const hosted = isHostedEnvironment(process.env);
  const problems = [
    ...appUrlProblems(process.env.NEXT_PUBLIC_APP_URL, { production, hosted }),
    ...databaseUrlProblems(data.DATABASE_URL, { production, hosted }),
    ...supabaseUrlProblems(data.NEXT_PUBLIC_SUPABASE_URL, { hosted }),
    ...publishableKeyProblems(process.env),
    ...secretKeyProblems(process.env),
    ...partnerMapMockProblems(process.env),
    ...clientIpConfigProblems({
      hosted,
      vercel: process.env.VERCEL === "1",
      header: process.env.CLIENT_IP_HEADER || undefined,
      proxyCount: process.env.TRUSTED_PROXY_COUNT || undefined,
    }),
  ];
  if (production && data.EDIT_TOKEN_SECRET.length < 32) {
    problems.push("EDIT_TOKEN_SECRET must be at least 32 characters in production (openssl rand -hex 32)");
  }
  problems.push(
    ...partnerAuthConfigProblems({
      hosted,
      emailTransport: data.PARTNER_EMAIL_TRANSPORT,
      resendApiKey: data.RESEND_API_KEY,
      emailFrom: data.PARTNER_EMAIL_FROM,
      phoneEnabled: data.PARTNER_PHONE_AUTH_ENABLED,
      smsProvider: data.PARTNER_SMS_PROVIDER,
    }),
  );
  if (data.CHECKOUT_PILOT_PRICE_MINOR !== null) {
    // The pilot price is for one named card during the closed pilot only.
    if (data.CHECKOUT_PILOT_QR_IDS.length !== 1) {
      problems.push("CHECKOUT_PILOT_PRICE_MINOR requires exactly one QR id in CHECKOUT_PILOT_QR_IDS");
    }
    if (data.CHECKOUT_ENABLED) {
      problems.push("CHECKOUT_PILOT_PRICE_MINOR must be unset when CHECKOUT_ENABLED=true (public checkout)");
    }
  }
  if (problems.length > 0) {
    throw new Error(`Unsafe environment configuration:\n- ${problems.join("\n- ")}`);
  }

  if (data.PAYMENTS_PROVIDER === "BOG") {
    const required = {
      BOG_CLIENT_ID: data.BOG_CLIENT_ID,
      BOG_CLIENT_SECRET: data.BOG_CLIENT_SECRET,
      BOG_API_BASE_URL: data.BOG_API_BASE_URL,
      BOG_WEBHOOK_SIGNING_KEY: data.BOG_WEBHOOK_SIGNING_KEY,
    };
    const missing = Object.entries(required)
      .filter(([, v]) => !v)
      .map(([k]) => k);
    if (missing.length > 0) {
      throw new Error(
        `PAYMENTS_PROVIDER=BOG requires ${missing.join(", ")} to be set. ` +
          "Configuration must fail closed here rather than fall back to TEST.",
      );
    }
    const bogProblems = bogUrlProblems({ apiBaseUrl: data.BOG_API_BASE_URL!, tokenUrl: data.BOG_OAUTH_TOKEN_URL, hosted });
    try {
      const key = createPublicKey({ key: data.BOG_WEBHOOK_SIGNING_KEY!.replace(/\\n/g, "\n"), format: "pem" });
      if (key.asymmetricKeyType !== "rsa") bogProblems.push("BOG_WEBHOOK_SIGNING_KEY must be an RSA public key");
    } catch {
      bogProblems.push("BOG_WEBHOOK_SIGNING_KEY is not a PEM public key");
    }
    if (bogProblems.length > 0) {
      throw new Error(`Unsafe BOG configuration:\n- ${bogProblems.join("\n- ")}`);
    }
  }

  const publishable = resolvePublishableKey(process.env)!;
  const secret = resolveSecretKey(process.env)!;
  // Drop the raw variables so nothing can bypass the resolution above.
  const rest: Partial<RawEnv> = { ...data };
  delete rest.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete rest.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete rest.SUPABASE_SECRET_KEY;
  delete rest.SUPABASE_SERVICE_ROLE_KEY;
  return {
    ...(rest as Omit<RawEnv, LegacyKeyVars>),
    SUPABASE_PUBLISHABLE_KEY: publishable.key,
    SUPABASE_SECRET_KEY: secret.key,
    SUPABASE_KEY_SOURCE: { publishable: publishable.source, secret: secret.source },
  };
}

export const env = loadEnv();

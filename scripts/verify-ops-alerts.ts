import Module from "node:module";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * verify:ops-alerts — Telegram ops alerts, reconciliation alert lines and the
 * daily financial report, without a database or the real Telegram API
 * (a local HTTP sink stands in for api.telegram.org).
 */
// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

// Minimal env so lib/env.ts loads; nothing here connects to a database.
process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:1/unused";
process.env.EDIT_TOKEN_SECRET ??= "verify-ops-alerts-edit-token-secret";
process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000";
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://127.0.0.1:1";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= "sb_publishable_verify_ops_alerts";
process.env.SUPABASE_SECRET_KEY ??= "sb_secret_verify_ops_alerts_dummy_value";

const { env } = require("../src/lib/env") as typeof import("../src/lib/env");
const tg = require("../src/lib/ops/telegram") as typeof import("../src/lib/ops/telegram");
const { buildDailyReport, crossedLimits } = require("../src/lib/payments/daily-report") as typeof import("../src/lib/payments/daily-report");
const { buildReconcileAlert, alertLines } = require("../src/lib/payments/reconcile-alerts") as typeof import("../src/lib/payments/reconcile-alerts");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mutableEnv = env as any;
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
}

type Hit = { path: string; body: { chat_id?: string; text?: string } };
const hits: Hit[] = [];
let mode: "ok" | "error" | "hang" = "ok";
const sink = createServer((req: IncomingMessage, res: ServerResponse) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    hits.push({ path: req.url ?? "", body: JSON.parse(raw || "{}") });
    if (mode === "hang") return; // never answers
    res.statusCode = mode === "ok" ? 200 : 500;
    res.end(JSON.stringify({ ok: mode === "ok" }));
  });
});

const TOKEN = "123456789:AAFakeTokenForVerificationOnly_abcdefghij";
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function captureStderr<T>(fn: () => Promise<T>): Promise<{ value: T; out: string }> {
  const orig = { e: console.error, w: console.warn };
  let out = "";
  console.error = (...a: unknown[]) => (out += a.join(" ") + "\n");
  console.warn = (...a: unknown[]) => (out += a.join(" ") + "\n");
  return fn().then(
    (value) => ((console.error = orig.e), (console.warn = orig.w), { value, out }),
    (err) => {
      console.error = orig.e;
      console.warn = orig.w;
      throw err;
    },
  );
}

async function main() {
  await new Promise<void>((r) => sink.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(sink.address() as AddressInfo).port}`;

  // A — unconfigured: no network, false, a structured log line only
  mutableEnv.TELEGRAM_BOT_TOKEN = undefined;
  mutableEnv.TELEGRAM_ALERT_CHAT_ID = undefined;
  mutableEnv.TELEGRAM_API_BASE_URL = base;
  const a = await captureStderr(() => tg.sendOpsAlert("critical", "T", ["x"]));
  check("A1 unconfigured → false", a.value === false);
  check("A2 unconfigured → no request", hits.length === 0);
  check("A3 unconfigured → logged delivered:false", a.out.includes('"delivered":false'));

  // B — configured, Telegram answers 200
  mutableEnv.TELEGRAM_BOT_TOKEN = TOKEN;
  mutableEnv.TELEGRAM_ALERT_CHAT_ID = "-1001234567890";
  const ok = await tg.sendOpsAlert("critical", "DUPLICATE_CAPTURE", ["order 1d0bbc9d", "amount 10.00 GEL"]);
  const hit = hits.at(-1);
  check("B1 delivered → true", ok === true);
  check("B2 path /bot<token>/sendMessage", hit?.path === `/bot${TOKEN}/sendMessage`, hit?.path);
  check("B3 chat_id", hit?.body.chat_id === "-1001234567890");
  check("B4 text carries severity + title + host", !!hit?.body.text?.includes("CRITICAL · DUPLICATE_CAPTURE") && !!hit?.body.text?.includes("localhost:3000"));
  check("B5 token never in the message text", !hit?.body.text?.includes(TOKEN));

  // C — Telegram error: false, never throws, token not logged
  mode = "error";
  const c = await captureStderr(() => tg.sendOpsAlert("warning", "T", ["x"]));
  check("C1 500 → false", c.value === false);
  check("C2 logged 'telegram answered 500'", c.out.includes("telegram answered 500"));
  check("C3 token not in logs", !c.out.includes(TOKEN) && !c.out.includes("AAFake"));

  // D — Telegram hangs: bounded by the 5 s timeout
  mode = "hang";
  const t0 = Date.now();
  const d = await captureStderr(() => tg.sendOpsAlert("info", "T", ["x"]));
  const took = Date.now() - t0;
  check("D1 hang → false", d.value === false);
  check("D2 bounded (< 7 s)", took < 7_000, `${took} ms`);
  check("D3 logged 'telegram timed out'", d.out.includes("telegram timed out"));
  // D4 — the payment-path form returns at once even while Telegram hangs
  const t1 = performance.now();
  tg.notifyOps("critical", "ACTIVATION_FAILED", ["order 1d0bbc9d"]);
  const syncMs = performance.now() - t1;
  check("D4 notifyOps returns immediately while Telegram hangs (< 20 ms)", syncMs < 20, `${syncMs.toFixed(1)} ms`);
  // D5 — no unhandled rejection escapes it (process stays alive and clean)
  let unhandled = false;
  process.once("unhandledRejection", () => (unhandled = true));
  await new Promise((r) => setTimeout(r, 5_500));
  check("D5 no unhandled rejection after the timeout", !unhandled);
  // D6 — production ignores TELEGRAM_API_BASE_URL (token only ever goes to api.telegram.org)
  mode = "ok";
  const before = hits.length;
  mutableEnv.NODE_ENV = "production";
  mutableEnv.TELEGRAM_API_BASE_URL = base;
  const origFetch = globalThis.fetch;
  let prodUrl = "";
  globalThis.fetch = (async (u: string) => ((prodUrl = String(u)), new Response("{}", { status: 200 }))) as typeof fetch;
  await tg.sendOpsAlert("info", "T", ["x"]);
  globalThis.fetch = origFetch;
  mutableEnv.NODE_ENV = "test";
  check("D6 production sends only to api.telegram.org", prodUrl.startsWith("https://api.telegram.org/bot") && hits.length === before, prodUrl.slice(0, 30));

  // E — formatting helpers
  check("E1 truncates long text", tg.formatOpsMessage("info", "T", ["x".repeat(5000)]).length < 3_600);
  check("E2 shortId = 8 chars", tg.shortId("1d0bbc9d-aaaa-bbbb-cccc-dddddddddddd") === "1d0bbc9d");
  check("E3 money", tg.money(1050) === "10.50 GEL" && tg.money(500, "USD") === "5.00 USD");

  // F — reconciliation alert lines
  const orderId = "1d0bbc9d-aaaa-bbbb-cccc-dddddddddddd";
  const alert = buildReconcileAlert({
    anomalies: [],
    remaining: [
      { kind: "DUPLICATE_CAPTURE", orderId, detail: "secret detail payer@example.com" },
      { kind: "STALE_PENDING", orderId: "22222222-aaaa-bbbb-cccc-dddddddddddd", detail: "x" },
    ],
    actions: [],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);
  const lines = alertLines(alert).join("\n");
  check("F1 critical severity", alert.severity === "critical");
  check("F2 kind listed", lines.includes("DUPLICATE_CAPTURE ×1"));
  check("F3 detail text never copied", !lines.includes("payer@example.com") && !lines.includes("secret detail"));
  check("F4 no full UUID", !UUID.test(lines));
  check("F5 info-only kinds not in refs", !lines.includes("22222222"));

  // G — daily report
  const limits = { dailyMinor: 100_000, monthlyMinor: 500_000, transactionMinor: 50_000 };
  const clean = {
    reportDate: "2026-12-04", paidCount: 3, paidMinor: 3000, maxPaymentMinor: 1000, failedCount: 1, stalePendingCount: 0,
    refundsRequested: 0, refundsCompletedCount: 0, refundsCompletedMinor: 0, commissionEarnedMinor: 900, commissionReversedMinor: 0,
    todaySoFarMinor: 1000, monthToDateMinor: 5100, allTimePaidCount: 6, allTimePaidMinor: 5100,
    invPaidWithoutCharge: 0, invCommissionMismatch: 0, invSplitMismatch: 0, invOverRefunded: 0, nonGelPaid: 0,
  };
  const g1 = buildDailyReport(clean, limits, 0);
  check("G1 clean day → info", g1.severity === "info");
  check("G2 invariants OK line", g1.lines.includes("Invariants: all OK"));
  check("G3 paid line", g1.lines.some((l) => l.includes("Paid: 3 · 30.00 GEL")));
  check("G4 invariant broken → critical", buildDailyReport({ ...clean, invCommissionMismatch: 1 }, limits, 0).severity === "critical");
  const g5 = buildDailyReport({ ...clean, todaySoFarMinor: 85_000 }, limits, 0);
  check("G5 daily limit 85% → warning + line", g5.severity === "warning" && g5.lines.some((l) => l.includes("daily BOG limit 85% used")));
  check("G6 monthly limit 80% → warning", buildDailyReport({ ...clean, monthToDateMinor: 400_000 }, limits, 0).severity === "warning");
  check("G7 over per-transaction → warning", buildDailyReport({ ...clean, maxPaymentMinor: 60_000 }, limits, 0).lines.some((l) => l.includes("per-transaction")));
  check("G8 non-GEL flagged", buildDailyReport({ ...clean, nonGelPaid: 1 }, limits, 0).lines.some((l) => l.includes("non-GEL")));
  check("G9 open anomalies → warning", buildDailyReport(clean, limits, 2).severity === "warning");
  check("G10 stale pending → warning", buildDailyReport({ ...clean, stalePendingCount: 1 }, limits, 0).severity === "warning");

  // H — limit thresholds (pure)
  const L = { dailyMinor: 100_000, monthlyMinor: 500_000 };
  const u0 = { day: "2026-12-04", month: "2026-12" };
  check("H1 under 80 % → nothing", crossedLimits({ ...u0, todayMinor: 79_999, monthMinor: 399_999 }, L).length === 0);
  const h2 = crossedLimits({ ...u0, todayMinor: 80_000, monthMinor: 0 }, L);
  check("H2 80 % day → one key day:…:0.8", h2.length === 1 && h2[0]!.key === "day:2026-12-04:0.8");
  const h3 = crossedLimits({ ...u0, todayMinor: 100_000, monthMinor: 500_000 }, L);
  check("H3 100 % → keys at level 1 for day and month", h3.map((c) => c.key).join(",") === "day:2026-12-04:1,month:2026-12:1");
  check("H4 month line says combined/conservative", h3[1]!.line.includes("combined"));
  check("H5 yesterday ≥ 80 % flagged in daily report", buildDailyReport({ ...clean, paidMinor: 90_000 }, limits, 0).lines.some((l) => l.includes("yesterday used 90%")));
  check("H6 report states what it cannot know", g1.lines.some((l) => l.includes("not separable")));

  sink.close();
  console.log(`\nverify:ops-alerts ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

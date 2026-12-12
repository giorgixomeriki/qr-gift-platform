/**
 * One real delivery test of the sender emails, before SENDER_EMAIL_ENABLED is
 * ever switched on. Sends to one owner-controlled address: the verification
 * code and the private-link email in Georgian and English, plus the reaction
 * and reply notes that verify:sender-access wrote to SENDER_TEST_REPLAY.
 *
 *   node --env-file=<local env> ./node_modules/.bin/tsx \
 *     scripts/ops/sender-email-test.ts [--send]
 *
 * Without --send it only lists what would go out. Needs for --send:
 * SENDER_TEST_TO, PARTNER_EMAIL_TRANSPORT=resend, RESEND_API_KEY,
 * PARTNER_EMAIL_FROM, SENDER_EMAIL_FROM. DATABASE_URL must be a local database (daily-limit
 * counter only). The links are random and open nothing; no greeting is used.
 */
import { existsSync, readFileSync } from "node:fs";
import Module from "node:module";
import type { OutgoingEmail } from "../../src/lib/notify/email";

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

const { sendEmail } = require("../../src/lib/notify/email") as typeof import("../../src/lib/notify/email");
const { generateEmailCode, sendPrivateLink, sendVerificationCode } = require("../../src/lib/greetings/sender-email") as typeof import("../../src/lib/greetings/sender-email");
const { generateSenderToken } = require("../../src/lib/greetings/sender-access") as typeof import("../../src/lib/greetings/sender-access");

async function main() {
  const send = process.argv.includes("--send");
  const to = process.env.SENDER_TEST_TO ?? "";
  const file = process.env.SENDER_TEST_REPLAY ?? "";
  if (!/@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "")) throw new Error("DATABASE_URL must be a local database");
  const notes = new Map<string, OutgoingEmail>();
  if (file && existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
      const m = JSON.parse(line) as OutgoingEmail;
      if (/^sender-(reaction|reply)-/.test(m.idempotencyKey)) notes.set(m.subject, m);
    }
  }
  const stamp = Date.now();
  const jobs: [string, () => Promise<void>][] = [
    ...(["ka", "en"] as const).flatMap((l): [string, () => Promise<void>][] => [
      [`code (${l})`, () => sendVerificationCode(to, l, generateEmailCode())],
      [`private link (${l})`, () => sendPrivateLink(to, l, generateSenderToken())],
    ]),
    ...[...notes.values()].map((m, i): [string, () => Promise<void>] => {
      const live = (s: string) => s.replace(/http:\/\/localhost:\d+/g, "https://qrapp.ge");
      return [m.subject, () => sendEmail({ ...m, to, from: process.env.SENDER_EMAIL_FROM, text: live(m.text), html: live(m.html), idempotencyKey: `sender-test-${stamp}-${i}` })];
    }),
  ];
  if (!send) return console.log(`dry run, nothing sent. ${jobs.length} emails:\n- ${jobs.map(([n]) => n).join("\n- ")}`);
  if (!/^[^\s@]+@[^\s@]+$/.test(to)) throw new Error("SENDER_TEST_TO is required");
  if (process.env.PARTNER_EMAIL_TRANSPORT !== "resend") throw new Error("PARTNER_EMAIL_TRANSPORT=resend is required");
  if (!process.env.SENDER_EMAIL_FROM) throw new Error("SENDER_EMAIL_FROM is required");
  for (const [name, job] of jobs) {
    await job();
    console.log(`accepted by Resend: ${name}`);
    await new Promise((r) => setTimeout(r, 700));
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : "failed");
    process.exit(1);
  },
);

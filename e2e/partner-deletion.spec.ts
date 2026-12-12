import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { expect, test } from "@playwright/test";
import { completeMfaEnrollment, createThrowawayAdmin, logIn } from "./admin-session";
import { createClient } from "@supabase/supabase-js";
import { resolveSecretKey } from "../src/lib/supabase/keys";

/**
 * Admin partner deletion (migrations/0041) in a real browser: the dialog
 * shows the database's counts (QR codes deleted, paid greetings preserved),
 * needs the partner's name, deletes, and the partner moves to "Deleted".
 * Seeds one partner: 3 unused cards + 1 paid ACTIVE greeting.
 */
const sql = postgres(process.env.MIGRATIONS_DATABASE_URL!, { max: 1 });
const authAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, resolveSecretKey(process.env)!.key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

test("admin deletes a partner: counts confirmed, paid greeting kept", async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const run = `${testInfo.project.name.slice(0, 6)}-${randomUUID().slice(0, 6)}`.toLowerCase();
  const name = `Delete Me ${run}`;
  const [partner] = await sql<{ id: string }[]>`insert into partners (slug, name, commission_rate_bps) values (${`del-e2e-${run}`}, ${name}, 3000) returning id`;
  const [batch] = await sql<{ id: string }[]>`insert into qr_batches (partner_id, label, quantity) values (${partner!.id}, ${`E2E ${run}`}, 4) returning id`;
  const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const tokens = ids.map(() => randomUUID().replace(/-/g, "").slice(0, 24).toUpperCase());
  for (let i = 0; i < 4; i++) {
    await sql`insert into qr_codes (id, public_token, batch_id, partner_id) values (${ids[i]!}, ${tokens[i]!}, ${batch!.id}, ${partner!.id})`;
  }
  // One paid, activated greeting (fixture written with triggers off, local stack only).
  const [theme] = await sql<{ id: string }[]>`select id from themes where key = 'minimal'`;
  const [product] = await sql<{ id: string }[]>`select id from products where key = 'PREMIUM_GREETING'`;
  await sql.begin(async (t) => {
    await t`set local session_replication_role = replica`;
    const [g] = await t<{ id: string }[]>`insert into greetings (qr_code_id, theme_id, product_id, status, activated_at)
      values (${ids[3]!}, ${theme!.id}, ${product!.id}, 'ACTIVE', now()) returning id`;
    await t`update qr_codes set status = 'ACTIVE', activated_at = now() where id = ${ids[3]!}`;
    await t`insert into orders (greeting_id, qr_code_id, partner_id, product_id, currency, gross_amount_minor, partner_commission_minor, platform_share_minor, commission_rate_bps, status, paid_at)
      values (${g!.id}, ${ids[3]!}, ${partner!.id}, ${product!.id}, 'GEL', 1000, 300, 700, 3000, 'PAID', now())`;
  });

  const admin = await createThrowawayAdmin();
  const { data: list } = await authAdmin.auth.admin.listUsers({ perPage: 1000 });
  const adminUser = list.users.find((u) => u.email === admin.email)!;
  await authAdmin.auth.admin.updateUserById(adminUser.id, { app_metadata: { admin_mfa: { enrollment_until: new Date(Date.now() + 15 * 60_000).toISOString(), factor_ids: [] } } });
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: testInfo.project.use.baseURL! }]);
  await logIn(page, "/admin/login", admin.email, admin.password);
  await page.waitForURL(/\/admin\/mfa\/setup/);
  await completeMfaEnrollment(page);
  await expect(page).toHaveURL(/\/admin\/dashboard/);

  await page.goto(`/admin/partners/${partner!.id}`);
  await page.getByTestId("partner-delete-open").click();
  const dialog = page.getByTestId("partner-delete-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("partner-delete-qrToDelete")).toHaveText("3");
  await expect(dialog.getByTestId("partner-delete-paidPreserved")).toHaveText("1");
  await page.screenshot({ path: testInfo.outputPath("dialog.png") });
  const confirm = dialog.getByTestId("partner-delete-confirm");
  await expect(confirm).toBeDisabled();
  await dialog.getByTestId("partner-delete-name").fill("wrong name");
  await expect(confirm).toBeDisabled();
  await dialog.getByTestId("partner-delete-name").fill(name);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(dialog.getByTestId("partner-delete-done")).toContainText("3");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("partner-deleted-badge")).toBeVisible();
  await expect(page.getByTestId("partner-deleted-notice")).toBeVisible();
  await expect(page.getByTestId("partner-delete-open")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("deleted.png"), fullPage: true });

  const [row] = await sql`select deleted_at, status from partners where id = ${partner!.id}`;
  expect(row!.deleted_at).not.toBeNull();
  expect(row!.status).toBe("SUSPENDED");
  expect((await sql`select count(*)::int n from qr_codes where partner_id = ${partner!.id}`)[0]!.n).toBe(1);

  await page.goto("/admin/partners");
  await expect(page.getByTestId("partner-row").filter({ hasText: name })).toHaveCount(0);
  await expect(page.getByTestId("deleted-partner-row").filter({ hasText: name })).toBeVisible();

  // Recipient link of the paid greeting still resolves; a deleted card is not found.
  const paidRes = await page.goto(`/g/${tokens[3]}`);
  expect(paidRes!.status()).toBeLessThan(400);
  const goneRes = await page.goto(`/g/${tokens[0]}`);
  expect(goneRes!.status()).toBe(404);
  await admin.cleanup();
});

test.afterAll(async () => {
  await sql.end();
});

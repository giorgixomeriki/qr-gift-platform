import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createAvailableQr } from "./fixtures";

/**
 * Physical draft expiry (migrations/0038, components/greeting/draft-activity-keeper.tsx).
 * The shop scenario end to end: an employee starts a card and walks away; a
 * second phone only sees "in progress"; after the idle timeout the first
 * phone's next tap shows the expired notice, and the card is fresh again for
 * the next customer. The browser clock is driven so the 45 s ping spacing
 * does not slow the test; the server's clock is aged in the database.
 */
const sql = postgres(process.env.MIGRATIONS_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres", { max: 1 });

async function cardState(publicToken: string) {
  const [row] = await sql`
    select q.status as qr, g.status as greeting, g.edit_token_hash is not null as has_token, g.draft_activity_at as activity,
           (select count(*)::int from greeting_content c where c.greeting_id = g.id) as content
      from qr_codes q left join greetings g on g.qr_code_id = q.id where q.public_token = ${publicToken}`;
  return row!;
}

test.afterAll(async () => {
  await sql.end();
});

test("abandoned card: second device locked out, expiry notice, clean restart for the next customer", async ({ browser, page }) => {
  const qr = await createAvailableQr();
  try {
    await page.goto(`/g/${qr.publicToken}`);
    await expect(page.getByTestId("sender-entry")).toBeVisible();
    // Scanning / opening the card created nothing.
    expect((await cardState(qr.publicToken)).greeting).toBeNull();

    await page.getByTestId("start-greeting-button").click();
    await expect(page.getByTestId("sender-entry")).toBeHidden();
    await expect.poll(async () => (await cardState(qr.publicToken)).qr).toBe("DRAFT");
    // The editor fully loaded on real timers first (dev mode compiles its lazy
    // chunks on demand; a jumped fake clock would time their loading out), then
    // a controllable browser clock for the 45 s ping spacing.
    await page.waitForLoadState("networkidle");
    await expect(page.locator('[data-testid$="-step"]').first()).toBeVisible({ timeout: 60_000 });
    await page.clock.install();
    const started = await cardState(qr.publicToken);

    // No input for two (browser) minutes: no ping, the server clock does not move.
    await page.clock.fastForward("02:00");
    expect((await cardState(qr.publicToken)).activity?.getTime()).toBe(started.activity?.getTime());

    // A tap after the ping spacing: one ping, the server records activity.
    await page.mouse.click(5, 5);
    await expect.poll(async () => (await cardState(qr.publicToken)).activity?.getTime()).toBeGreaterThan(started.activity!.getTime());

    // A second phone scanning the card sees "in progress" — none of the draft.
    const other = await browser.newContext();
    const second = await other.newPage();
    await second.goto(`/g/${qr.publicToken}`);
    await expect(second.getByTestId("sender-entry")).toHaveCount(0);
    await expect(second.locator("body")).not.toContainText("start-greeting");

    // The employee walks away: the server sees 6 idle minutes.
    await sql`update greetings set draft_activity_at = now() - interval '6 minutes', updated_at = now() - interval '6 minutes'
               where qr_code_id = (select id from qr_codes where public_token = ${qr.publicToken})`;
    await sql`update greeting_content set updated_at = now() - interval '6 minutes', created_at = now() - interval '6 minutes'
               where greeting_id = (select g.id from greetings g join qr_codes q on q.id = g.qr_code_id where q.public_token = ${qr.publicToken})`;
    await page.clock.fastForward("01:00");
    await page.mouse.click(5, 5);
    await expect(page.getByTestId("draft-expired")).toBeVisible();
    const expired = await cardState(qr.publicToken);
    expect(expired.qr).toBe("AVAILABLE");
    expect(expired.has_token).toBe(false);
    expect(expired.content).toBe(0);

    // The next customer (the second phone) gets a clean start on the same card.
    await second.reload();
    await expect(second.getByTestId("sender-entry")).toBeVisible();
    await second.getByTestId("start-greeting-button").click();
    await expect(second.getByTestId("sender-entry")).toBeHidden();
    await expect.poll(async () => (await cardState(qr.publicToken)).qr).toBe("DRAFT");

    // The first phone's "Start again" now finds the card taken by the new customer.
    await page.getByTestId("draft-expired").getByRole("link").click();
    await expect(page.getByTestId("sender-entry")).toHaveCount(0);
    await other.close();
  } finally {
    await qr.cleanup();
  }
});

// 2026-12-09 real-phone report: typed and uploaded, opened checkout, closed
// Chrome, came back after 5 minutes on the same phone — the old content was
// still there. Two causes: an unpaid checkout order (PENDING_PAYMENT from
// checkout entry, no bank attempt) held the draft for ever (fixed in
// migrations/0040), and the device's message/design copies were keyed by the
// greeting row, which the next draft reuses (now keyed per draft session).
test("same phone after closing the browser: unpaid checkout draft expires, no old text comes back", async ({ context, page }) => {
  const qr = await createAvailableQr();
  try {
    await page.goto(`/g/${qr.publicToken}`);
    await page.getByTestId("start-greeting-button").click();
    await expect.poll(async () => (await cardState(qr.publicToken)).qr).toBe("DRAFT");
    await expect(page.locator('[data-testid$="-step"]').first()).toBeVisible({ timeout: 60_000 }); // editor open: the edit cookie is set
    await page.goto(`/g/${qr.publicToken}?step=create`);
    const field = page.locator("#greeting-message");
    await field.fill("Customer A private words");
    await expect.poll(async () => (await cardState(qr.publicToken)).content).toBeGreaterThan(0); // autosaved
    const [g] = await sql`select g.id, g.product_id, q.id as qr_id, q.partner_id from greetings g join qr_codes q on q.id = g.qr_code_id where q.public_token = ${qr.publicToken}`;
    // The device also holds an old-format copy (pre-fix key = greeting id only).
    await page.evaluate((id) => localStorage.setItem(`qrs:message:${id}`, "Customer A legacy copy"), g!.id as string);
    // Checkout step opened (the order a real provider creates at entry), Pay never pressed.
    const [order] = await sql`insert into orders (greeting_id, qr_code_id, partner_id, product_id, currency, gross_amount_minor, partner_commission_minor, platform_share_minor, status)
      values (${g!.id}, ${g!.qr_id}, ${g!.partner_id}, ${g!.product_id}, 'GEL', 1000, 300, 700, 'PENDING_PAYMENT') returning id`;

    await page.close(); // Chrome closed; the device storage stays
    await sql`update greetings set draft_activity_at = now() - interval '6 minutes', updated_at = now() - interval '6 minutes' where id = ${g!.id}`;
    await sql`update greeting_content set updated_at = now() - interval '6 minutes', created_at = now() - interval '6 minutes' where greeting_id = ${g!.id}`;

    const again = await context.newPage(); // same phone scans again
    await again.goto(`/g/${qr.publicToken}`);
    await expect(again.getByTestId("sender-entry")).toBeVisible();
    const st = await cardState(qr.publicToken);
    expect([st.qr, st.has_token, st.content]).toEqual(["AVAILABLE", false, 0]);
    expect((await sql`select status from orders where id = ${order!.id}`)[0]!.status).toBe("CANCELED");

    await again.getByTestId("start-greeting-button").click();
    await expect.poll(async () => (await cardState(qr.publicToken)).qr).toBe("DRAFT");
    await expect(again.locator('[data-testid$="-step"]').first()).toBeVisible({ timeout: 60_000 }); // editor open: the edit cookie is set
    await again.goto(`/g/${qr.publicToken}?step=create`);
    await expect(again.locator("#greeting-message")).toHaveValue("");
    // Once the wizard is hydrated, no copy of the previous session's text is left on the device.
    await expect
      .poll(() => again.evaluate(() => Object.keys(localStorage).filter((k) => /Customer A/.test(localStorage.getItem(k) ?? ""))))
      .toEqual([]);
  } finally {
    await sql`delete from orders where qr_code_id = (select id from qr_codes where public_token = ${qr.publicToken})`.catch(() => {});
    await qr.cleanup();
  }
});

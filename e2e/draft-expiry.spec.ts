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

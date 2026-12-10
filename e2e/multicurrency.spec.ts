import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { createAvailableQr } from "./fixtures";

/**
 * Multicurrency online gifts (migrations/0042), TEST payments only.
 *
 *  1. Automatic currency from the browser's time zone (no permission prompt):
 *     Tbilisi → ₾ GEL, Berlin → € EUR, New York → $ USD.
 *  2. Manual choice is remembered, and language and currency stay independent.
 *  3. Online gift: checkout shows the chosen currency, switching re-prices on
 *     the server, the paid order is exactly what was shown.
 *  4. A physical card stays 10 ₾ GEL with no switch, whatever the preference.
 *
 * Runs in desktop Chromium and Pixel 7 emulation.
 */
const sql = postgres(process.env.MIGRATIONS_DATABASE_URL!, { max: 1, onnotice: () => {} });
test.afterAll(async () => {
  await sql.end();
});

/** A new browser profile (no cookies) with the project's device and a given time zone. */
async function freshContext(browser: import("@playwright/test").Browser, timezoneId: string, project: { use: Record<string, unknown> }, baseURL: string | undefined) {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = project.use as Record<string, never>;
  return browser.newContext({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, timezoneId, locale: "en-US", baseURL });
}

async function priceOnGift(page: Page) {
  await page.goto("/en/gift");
  const price = page.getByTestId("online-gift-price");
  await expect(price).toBeVisible();
  return price;
}

for (const [zone, currency, symbol] of [
  ["Asia/Tbilisi", "GEL", "₾"],
  ["Europe/Berlin", "EUR", "€"],
  ["America/New_York", "USD", "$"],
] as const) {
  test(`auto currency from time zone ${zone} → ${currency}`, async ({ browser, baseURL }, info) => {
    const context = await freshContext(browser, zone, info.project, baseURL);
    const page = await context.newPage();
    const price = await priceOnGift(page);
    // First visit: the browser stores only a 2-letter country hint, then the server re-suggests once.
    await expect(price).toHaveAttribute("data-currency", currency);
    await expect(price).toContainText(symbol);
    await expect(page.getByTestId(`currency-${currency}`)).toHaveAttribute("aria-pressed", "true");
    const cookies = await context.cookies();
    const hint = cookies.find((c) => c.name === "qr_cur_tz");
    expect(hint?.value, "only a country code is stored").toMatch(/^[A-Z]{2}$/);
    expect(cookies.some((c) => c.name === "qr_currency"), "no manual choice recorded").toBe(false);
    await context.close();
  });
}

test("manual choice is remembered and independent of language", async ({ browser, baseURL }, info) => {
  const context = await freshContext(browser, "Asia/Tbilisi", info.project, baseURL);
  const page = await context.newPage();
  const price = await priceOnGift(page);
  await expect(price).toHaveAttribute("data-currency", "GEL");
  await page.getByTestId("currency-USD").click();
  await expect(price).toHaveAttribute("data-currency", "USD");
  await expect(price).toContainText("4.99");
  await page.reload();
  await expect(page.getByTestId("online-gift-price")).toHaveAttribute("data-currency", "USD");
  // Switch language: currency stays USD; Georgian copy appears.
  await page.getByTestId("locale-ka").click();
  await page.waitForURL((u) => u.pathname === "/gift");
  await page.reload(); // a fresh server render: both choices come from their own cookies
  await expect(page.locator("html")).toHaveAttribute("lang", "ka");
  await expect(page.getByTestId("online-gift-price")).toHaveAttribute("data-currency", "USD");
  // Switch currency: language stays Georgian.
  await page.getByTestId("currency-EUR").click();
  await expect(page.getByTestId("online-gift-price")).toHaveAttribute("data-currency", "EUR");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ka");
  await expect(page.getByTestId("online-gift-price")).toHaveAttribute("data-currency", "EUR");
  const names = (await context.cookies()).map((c) => `${c.name}=${c.value}`);
  expect(names).toEqual(expect.arrayContaining(["NEXT_LOCALE=ka", "qr_currency=EUR"]));
  // The international landing shows the same remembered currency.
  await page.goto("/en/digital-greetings");
  await expect(page.getByTestId("intl-price-amount")).toHaveAttribute("data-currency", "EUR");
  await context.close();
});

async function wizardToCheckout(page: Page) {
  await expect(page.getByTestId("theme-step")).toBeVisible();
  await page.getByTestId("theme-option-romantic").click();
  await page.getByTestId("wizard-continue").click();
  await page.getByTestId("message-textarea").fill("Multicurrency e2e greeting.");
  await page.getByTestId("wizard-continue").click();
  await expect(page.getByTestId("preview-step")).toBeVisible();
  await page.getByTestId("preview-activate-cta").click();
  await expect(page.getByTestId("checkout-step")).toBeVisible();
}

async function payTest(page: Page) {
  await page.getByTestId("checkout-consent").check();
  await page.getByTestId("checkout-consent-activation").check();
  await page.getByTestId("checkout-pay").click();
}

test("online gift: USD shown, switched to EUR in checkout, paid exactly as shown", async ({ browser, baseURL }, info) => {
  const context: BrowserContext = await freshContext(browser, "America/New_York", info.project, baseURL);
  const page = await context.newPage();
  await priceOnGift(page);
  await expect(page.getByTestId("online-gift-price")).toHaveAttribute("data-currency", "USD");
  await page.getByTestId("online-gift-create").click();
  await page.waitForURL(/\/g\/[A-Z0-9]{24}/);
  const token = new URL(page.url()).pathname.split("/").pop()!;
  await wizardToCheckout(page);

  const amount = page.getByTestId("checkout-amount");
  await expect(amount).toHaveAttribute("data-currency", "USD");
  await expect(amount).toContainText("4.99");
  await expect(page.getByTestId("checkout-currency")).toContainText("USD");
  await expect(page.getByTestId("checkout-pay")).toContainText("4.99");

  await page.getByTestId("currency-EUR").click();
  await expect(amount).toHaveAttribute("data-currency", "EUR");
  await expect(amount).toContainText("€");
  await expect(page.getByTestId("checkout-pay")).toContainText("€");
  await expect(page.getByTestId("checkout-currency")).toContainText("EUR");

  await payTest(page);
  await expect.poll(async () => (await sql`select o.status, o.currency, o.gross_amount_minor from orders o join qr_codes q on q.id = o.qr_code_id where q.public_token = ${token} and o.status = 'PAID'`)[0] ?? null, { timeout: 30_000 }).toMatchObject({ status: "PAID", currency: "EUR", gross_amount_minor: 499 });
  const all = await sql`select o.status, o.currency from orders o join qr_codes q on q.id = o.qr_code_id where q.public_token = ${token} order by o.created_at`;
  expect(all.map((o) => `${o.currency}:${o.status}`)).toEqual(["USD:CANCELED", "EUR:PAID"]);
  const [g] = await sql`select g.status from greetings g join qr_codes q on q.id = g.qr_code_id where q.public_token = ${token}`;
  expect(g!.status).toBe("ACTIVE");
  await context.close();
});

test("physical card stays 10 ₾ GEL with no switch, even with a USD preference", async ({ browser, baseURL }, info) => {
  const qr = await createAvailableQr();
  const context = await freshContext(browser, "America/New_York", info.project, baseURL);
  await context.addCookies([{ name: "qr_currency", value: "USD", url: baseURL! }]);
  const page = await context.newPage();
  try {
    await page.goto(`/g/${qr.publicToken}`);
    await page.getByTestId("start-greeting-button").click();
    await wizardToCheckout(page);
    const amount = page.getByTestId("checkout-amount");
    await expect(amount).toHaveAttribute("data-currency", "GEL");
    await expect(amount).toContainText("₾");
    await expect(page.getByTestId("currency-switcher")).toHaveCount(0);
    await payTest(page);
    await expect.poll(async () => (await sql`select o.status, o.currency, o.gross_amount_minor, o.partner_commission_minor from orders o join qr_codes q on q.id = o.qr_code_id where q.public_token = ${qr.publicToken} and o.status = 'PAID'`)[0] ?? null, { timeout: 30_000 }).toMatchObject({ currency: "GEL", gross_amount_minor: 1000, partner_commission_minor: 300 });
  } finally {
    await context.close();
    await qr.cleanup();
  }
});

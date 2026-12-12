import { readFileSync } from "node:fs";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { closeFixtures, createAvailableQr } from "./fixtures";

/**
 * Private sender access, end to end: pay → private link → a second device →
 * the recipient reacts → email → replace and turn off. Each person is a
 * separate browser context, i.e. a separate device with no shared cookies.
 *
 * Needs a running `next dev` (TEST payments are refused in production builds; the private pages' headers are
 * production-only, next.config.ts) with REACTIONS_ENABLED,
 * SENDER_ACCESS_ENABLED, SENDER_EMAIL_ENABLED and ONLINE_GIFT_ENABLED = 1,
 * PARTNER_EMAIL_TRANSPORT=log and PARTNER_EMAIL_LOG_FILE.
 */
const MESSAGE = "Happy birthday, Nino. I am so proud of you.";
const REPLY = "Thank you, I cried a little";
const EMAIL = `e2e-${Date.now()}@example.com`;
const LINK = /^http.*\/my-gift#[A-Za-z0-9_-]{43}$/;

const lastMail = () => JSON.parse(readFileSync(process.env.PARTNER_EMAIL_LOG_FILE!, "utf8").trim().split("\n").at(-1)!) as { to: string; subject: string; text: string };

/** Everything a device sends to the server: where a private token must never appear, save the one action body that opens it. */
function recordRequests(page: Page) {
  const seen: string[] = [];
  page.on("request", (r) => seen.push(`${r.url()} ${r.headers()["referer"] ?? ""}`));
  return seen;
}

async function device(browser: Browser, locale = "en"): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext();
  if (locale) await ctx.addCookies([{ name: "NEXT_LOCALE", value: locale, url: process.env.NEXT_PUBLIC_APP_URL! }]);
  return { ctx, page: await ctx.newPage() };
}

async function createAndPay(page: Page) {
  await expect(page.getByTestId("theme-step")).toBeVisible();
  await page.getByTestId("theme-option-romantic").click();
  await page.getByTestId("wizard-continue").click();
  await page.getByTestId("message-textarea").fill(MESSAGE);
  await page.getByTestId("wizard-continue").click();
  await page.getByTestId("preview-activate-cta").click();
  await expect(page.getByTestId("checkout-amount")).toHaveText(/\d/);
  await page.getByTestId("checkout-consent").check();
  await page.getByTestId("checkout-consent-activation").check();
  await page.getByTestId("checkout-pay").click();
}

/** Opens the envelope; a tap before the page is interactive does nothing, so it is repeated until the message shows. */
async function openEnvelope(page: Page) {
  await expect(async () => {
    const open = page.getByTestId("greeting-tap-to-open");
    if (await open.isVisible()) await open.click({ timeout: 1_000 }).catch(() => undefined);
    await expect(page.getByTestId("greeting-message-beat")).toBeVisible({ timeout: 8_000 });
  }).toPass({ timeout: 40_000 });
}

test.afterAll(async () => closeFixtures());

test("physical card: the whole journey across devices", async ({ browser }) => {
  const qr = await createAvailableQr();
  const sender = await device(browser);
  await sender.page.goto(`/g/${qr.publicToken}`);
  await sender.page.getByTestId("start-greeting-button").click();
  await createAndPay(sender.page);

  // Payment success: both links, the warning, and no printable card for a printed card.
  await sender.page.waitForURL(/\/my-gift\/[0-9a-f-]{36}\?paid=1$/);
  const pageUrl = sender.page.url().split("?")[0]!;
  await expect(sender.page.getByRole("heading", { level: 1 })).toHaveText("Your greeting is live");
  await expect(sender.page.getByTestId("delivery-recipient-url")).toHaveValue(new RegExp(`/g/${qr.publicToken}$`));
  await expect(sender.page.getByTestId("private-link-url")).toHaveValue(LINK);
  await expect(sender.page.getByTestId("private-link-warning")).toBeVisible();
  await expect(sender.page.getByTestId("sender-print-card")).toHaveCount(0);
  const link = await sender.page.getByTestId("private-link-url").inputValue();
  const token = link.split("#")[1]!;
  if (process.env.E2E_SHOTS) await sender.page.screenshot({ path: `${process.env.E2E_SHOTS}/paid.png`, fullPage: true });
  await sender.page.reload();
  await expect(sender.page.getByTestId("private-link-url")).toHaveValue(link); // a reload never changes a saved link
  await expect(sender.page.getByTestId("sender-opened")).toHaveAttribute("data-opened", "no");

  // A stranger with the page's address, the recipient link or a wrong token gets nothing.
  const stranger = await device(browser);
  await stranger.page.goto(pageUrl);
  await expect(stranger.page.getByTestId("sender-no-access")).toBeVisible();
  await stranger.page.goto(`/my-gift#${"A".repeat(43)}`);
  await expect(stranger.page.getByTestId("sender-open")).toHaveAttribute("data-state", "denied");
  await stranger.page.goto("about:blank");
  await stranger.page.goto(`/my-gift#${qr.publicToken}`);
  await expect(stranger.page.getByTestId("sender-open")).toHaveAttribute("data-state", "denied");
  expect((await stranger.page.request.get(`/api/greetings/${pageUrl.split("/").at(-1)}/confirmation`)).status()).toBe(404);

  // The sender's second device, with nothing but the link.
  const second = await device(browser);
  const seen = recordRequests(second.page);
  await second.page.goto(link);
  await expect(second.page.getByTestId("sender-page")).toBeVisible();
  expect(second.page.url()).toBe(pageUrl);
  expect(seen.some((u) => u.includes(token))).toBe(false); // not in any address or referrer
  await expect(second.page.getByTestId("sender-reaction-waiting")).toBeVisible();

  // The sender looking at their own greeting from there is recognised: not an opening.
  await second.page.getByTestId("sender-preview").click();
  await expect(second.page.getByTestId("sender-success-banner")).toBeVisible();
  await expect(second.page.getByTestId("download-confirmation")).toHaveCount(0);
  await openEnvelope(second.page);
  await second.page.goto(pageUrl);
  await expect(second.page.getByTestId("sender-opened")).toHaveAttribute("data-opened", "no");

  // Optional email, confirmed with a code.
  await second.page.getByTestId("sender-email-input").fill(EMAIL);
  await second.page.getByTestId("sender-email-consent").check();
  await second.page.getByTestId("sender-email-start").click();
  await expect(second.page.getByTestId("sender-email")).toHaveAttribute("data-state", "code");
  await second.page.getByTestId("sender-email-code").fill("000000");
  await second.page.getByTestId("sender-email-verify").click();
  await expect(second.page.getByTestId("sender-email-status")).toHaveText("That code isn’t right.");
  const code = /\b\d{6}\b/.exec(lastMail().text)![0];
  await second.page.getByTestId("sender-email-code").fill(code);
  await second.page.getByTestId("sender-email-verify").click();
  await expect(second.page.getByTestId("sender-email")).toHaveAttribute("data-state", "verified");
  await expect(second.page.getByTestId("sender-email-address")).toContainText("e•••@example.com");
  expect(lastMail().to).toBe(EMAIL);
  expect(lastMail().text).toContain(link);

  // The recipient: opens, reacts, replies — and sees nothing of the sender's.
  const recipient = await device(browser);
  await recipient.page.goto(`/g/${qr.publicToken}`);
  await openEnvelope(recipient.page);
  expect(await recipient.page.content()).not.toContain(token);
  await expect(recipient.page.getByTestId("sender-page-link")).toHaveCount(0);
  await recipient.page.getByTestId("greeting-continue").click();
  await recipient.page.getByTestId("reaction-love").click();
  await expect.poll(() => lastMail().subject).toBe("QR STARR: there is a reaction to your greeting");
  await recipient.page.getByTestId("reaction-reply").fill(REPLY);
  await recipient.page.getByTestId("reaction-reply-send").click();
  await expect.poll(() => lastMail().subject).toBe("QR STARR: there is a reply to your greeting");
  expect(lastMail().text).not.toContain(REPLY);

  await second.page.getByTestId("sender-refresh").click();
  await expect(second.page.getByTestId("sender-reaction")).toContainText(REPLY);
  await expect(second.page.getByTestId("sender-opened")).toHaveAttribute("data-opened", "yes");
  if (process.env.E2E_SHOTS) await second.page.screenshot({ path: `${process.env.E2E_SHOTS}/reaction.png`, fullPage: true });

  // The notification's own link works on a third device.
  const third = await device(browser);
  await third.page.goto(/http\S+\/my-gift#\S+/.exec(lastMail().text)![0]);
  await expect(third.page.getByTestId("sender-reaction")).toContainText(REPLY);

  // Replace: every other device loses access at once, the new link works.
  await sender.page.reload({ waitUntil: "networkidle" });
  await sender.page.locator("summary", { hasText: "Replace or turn off" }).click();
  await sender.page.getByTestId("private-link-rotate").click();
  await sender.page.getByTestId("private-link-confirm").click();
  await expect(sender.page.getByTestId("private-link-status")).toHaveText("New link ready. The old one no longer works.");
  const fresh = await sender.page.getByTestId("private-link-url").inputValue();
  expect(fresh).not.toBe(link);
  for (const d of [second, third]) {
    await d.page.reload();
    await expect(d.page.getByTestId("sender-no-access")).toBeVisible();
  }
  await stranger.page.goto("about:blank");
  await stranger.page.goto(link);
  await expect(stranger.page.getByTestId("sender-open")).toHaveAttribute("data-state", "denied");
  await second.page.goto(fresh);
  await expect(second.page.getByTestId("sender-page")).toBeVisible();
  await second.page.waitForLoadState("networkidle"); // interactive before the taps below

  // Turn off, from the linked device: it goes too, the original browser stays.
  await second.page.locator("summary", { hasText: "Replace or turn off" }).click();
  await second.page.getByTestId("private-link-revoke").click();
  await second.page.getByTestId("private-link-confirm").click();
  await expect(second.page.getByTestId("sender-no-access")).toBeVisible();
  await sender.page.reload();
  await expect(sender.page.getByTestId("private-link")).toHaveAttribute("data-state", "revoked");
  await expect(sender.page.getByTestId("sender-reaction")).toContainText(REPLY);
  for (const d of [sender, second, third, stranger, recipient]) await d.ctx.close();
});

test("online gift (Georgian): delivery page has both links; card and downloads work from another device", async ({ browser }) => {
  const sender = await device(browser, "ka");
  await sender.page.goto("/gift");
  await sender.page.getByTestId("online-gift-create").click();
  await createAndPay(sender.page);
  await sender.page.waitForURL(/\/gift\/[A-Z0-9]{24}$/);
  const delivery = new URL(sender.page.url()).pathname;
  await expect(sender.page.getByTestId("delivery-recipient-url")).toBeVisible();
  await expect(sender.page.getByTestId("private-link-url")).toHaveValue(LINK);
  if (process.env.E2E_SHOTS) await sender.page.screenshot({ path: `${process.env.E2E_SHOTS}/online-ka.png`, fullPage: true });
  const link = await sender.page.getByTestId("private-link-url").inputValue();

  const stranger = await device(browser, "ka");
  await stranger.page.goto(delivery);
  await expect(stranger.page.getByTestId("delivery-no_access")).toBeVisible();
  expect((await stranger.page.request.get(`${delivery}/card?lang=ka`)).status()).toBe(404);

  // A new device without a language choice opens in the language the gift was bought in.
  const second = await device(browser, "");
  await second.page.goto(link);
  await expect(second.page.getByTestId("sender-print-card")).toBeVisible();
  await expect(second.page.locator("html")).toHaveAttribute("lang", "ka");
  const pdf = await second.page.request.get(`${delivery}/card?lang=ka`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  await second.page.goto(delivery);
  await expect(second.page.getByTestId("delivery-ready")).toBeVisible();
  for (const d of [sender, second, stranger]) await d.ctx.close();
});

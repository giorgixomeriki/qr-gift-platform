import { test, expect, type Page } from "@playwright/test";
import { consentAndPaymentCountsFor, createAvailableQr } from "./fixtures";

/**
 * Two production UX fixes (2026-12-09):
 *
 * 1. Favicon on every page, QR greeting pages included: the icon links must be
 *    in the server HTML's <head> (WebKit — Safari and every iOS browser —
 *    takes the tab icon only from there), never streamed into <body>.
 * 2. Checkout consent validation: Pay without both mandatory consents starts
 *    nothing; it scrolls to the first unticked box, outlines every unticked
 *    box in red, and shows a localized message that each tick clears.
 *
 * Runs in both projects (desktop Chromium + Pixel 7 emulation), each with its
 * own fresh card per locale.
 */

const MESSAGES = {
  ka: "გადახდის გასაგრძელებლად აუცილებელია თანხმობის მონიშვნა.",
  en: "Please accept the required terms to continue with payment.",
} as const;

function iconsInHead(html: string) {
  const headEnd = html.indexOf("</head>");
  const icons = [...html.matchAll(/<link[^>]+rel="(?:icon|apple-touch-icon)"[^>]*>/g)];
  return { headEnd, count: icons.length, allInHead: icons.length > 0 && icons.every((m) => m.index! < headEnd) };
}

test.describe("favicon", () => {
  let token: string;
  let cleanup: () => Promise<void>;
  test.beforeAll(async () => {
    const qr = await createAvailableQr();
    token = qr.publicToken;
    cleanup = qr.cleanup;
  });
  test.afterAll(async () => {
    await cleanup?.();
  });

  test("icon links are in the initial <head> on QR, checkout, public and error pages (ka + en)", async ({ request }) => {
    test.setTimeout(180_000); // next dev compiles each route on first request
    const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const paths = [
      `/g/${token}`,
      `/g/${token}?step=preview`,
      `/g/${token}?step=checkout`,
      "/g/E2EUNKNOWNTOKEN00000000",
      "/gift/E2EUNKNOWNTOKEN00000000",
      "/",
      "/en",
      "/gift",
      "/en/gift",
      "/terms",
      "/en/terms",
      "/privacy",
      "/how-it-works",
      "/no-such-page",
    ];
    for (const locale of ["ka", "en"]) {
      for (const path of paths) {
        const res = await request.get(path, { headers: { "user-agent": iPhone, cookie: `NEXT_LOCALE=${locale}` } });
        const html = await res.text();
        const r = iconsInHead(html);
        expect(r.count, `${locale} ${path}: icon links present`).toBe(3);
        expect(r.allInHead, `${locale} ${path}: icon links inside <head>`).toBe(true);
      }
    }
    for (const icon of ["/favicon.ico", "/icon.svg", "/apple-icon.png"]) {
      const res = await request.get(icon);
      expect(res.status(), icon).toBe(200);
      expect(res.headers()["content-type"], icon).toMatch(/^image\//);
    }
  });
});

async function reachCheckout(page: Page, token: string) {
  await page.goto(`/g/${token}`);
  await page.getByTestId("start-greeting-button").click();
  await expect(page.getByTestId("theme-step")).toBeVisible();
  await page.getByTestId("theme-option-romantic").click();
  await page.getByTestId("wizard-continue").click();
  await page.getByTestId("message-textarea").fill("Consent validation e2e greeting.");
  await page.getByTestId("wizard-continue").click();
  await expect(page.getByTestId("preview-step")).toBeVisible();
  await page.getByTestId("preview-activate-cta").click();
  await expect(page.getByTestId("checkout-step")).toBeVisible();
  await expect(page.getByTestId("checkout-amount")).toHaveText(/\d/);
}

async function inViewport(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  });
}

for (const locale of ["ka", "en"] as const) {
  test.describe(`checkout consent validation (${locale})`, () => {
    let token: string;
    let cleanup: () => Promise<void>;
    test.beforeAll(async () => {
      const qr = await createAvailableQr();
      token = qr.publicToken;
      cleanup = qr.cleanup;
    });
    test.afterAll(async () => {
      await cleanup?.();
    });

    test("Pay without consent is refused in place; ticking both lets the normal payment run", async ({ page, context, baseURL }) => {
      test.setTimeout(90_000);
      await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: baseURL! }]);
      await reachCheckout(page, token);

      const pay = page.getByTestId("checkout-pay");
      const error = page.getByTestId("checkout-consent-error");
      const termsRow = page.getByTestId("checkout-consent-row");
      const activationRow = page.getByTestId("checkout-consent-activation-row");

      // Nothing is pre-ticked, nothing is red before the first press.
      await expect(page.getByTestId("checkout-consent")).not.toBeChecked();
      await expect(page.getByTestId("checkout-consent-activation")).not.toBeChecked();
      await expect(error).toHaveCount(0);
      await expect(termsRow).not.toHaveAttribute("data-invalid");
      await expect(pay).toBeEnabled();
      // What opening checkout itself recorded (the order and its pending charge); a refused press must change none of it.
      await expect.poll(async () => (await consentAndPaymentCountsFor(token)).orders).not.toBe("");
      const before = await consentAndPaymentCountsFor(token);
      expect(before.consents).toBe(0);

      // Start at the top so the scroll to the consents is observable.
      await page.evaluate(() => window.scrollTo(0, 0));
      await pay.click();
      await expect(error).toHaveText(MESSAGES[locale]);
      await expect(error).toHaveAttribute("role", "alert");
      await expect(termsRow).toHaveAttribute("data-invalid", "true");
      await expect(activationRow).toHaveAttribute("data-invalid", "true");
      await expect(page.getByTestId("checkout-consent")).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByTestId("checkout-consent")).toBeFocused();
      await expect.poll(() => inViewport(page, "checkout-consent")).toBe(true);
      // Red border + subtle red background on the unticked rows (polled: the colours ease in).
      await expect.poll(() => termsRow.evaluate((el) => getComputedStyle(el).borderTopColor)).toMatch(/^rgba?\(179, 38, 30(, 1)?\)$/);
      await expect.poll(() => activationRow.evaluate((el) => getComputedStyle(el).borderTopColor)).toMatch(/^rgba?\(179, 38, 30(, 1)?\)$/);
      expect(await termsRow.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
      // Still on checkout, never auto-ticked, and nothing recorded or charged.
      await expect(page.getByTestId("checkout-step")).toBeVisible();
      await expect(page.getByTestId("checkout-consent")).not.toBeChecked();
      await expect(page.getByTestId("checkout-consent-activation")).not.toBeChecked();
      expect(await consentAndPaymentCountsFor(token)).toEqual(before);

      // Ticking the first clears its own highlight at once; the second stays red.
      await page.getByTestId("checkout-consent").check();
      await expect(termsRow).not.toHaveAttribute("data-invalid");
      await expect(page.getByTestId("checkout-consent")).not.toHaveAttribute("aria-invalid");
      await expect(activationRow).toHaveAttribute("data-invalid", "true");
      await expect(error).toBeVisible();

      // One consent is not enough: the press goes to the second box.
      await pay.click();
      await expect(page.getByTestId("checkout-consent-activation")).toBeFocused();
      await expect(page.getByTestId("checkout-consent-activation")).not.toBeChecked();
      expect(await consentAndPaymentCountsFor(token)).toEqual(before);

      await page.getByTestId("checkout-consent-activation").check();
      await expect(error).toHaveCount(0);
      await expect(activationRow).not.toHaveAttribute("data-invalid");

      // The valid path is unchanged: consent recorded, test payment, activation.
      await pay.click();
      await expect(page.getByTestId("sender-success-banner")).toBeVisible({ timeout: 20_000 });
      const after = await consentAndPaymentCountsFor(token);
      expect(after.consents).toBe(1);
      expect(after.orders).toContain("PAID");
    });
  });
}

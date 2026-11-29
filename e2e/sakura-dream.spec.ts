import path from "node:path";
import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { createAvailableQr } from "./fixtures";

/**
 * Sakura Dream, the eighth world (docs/design/SAKURA-DREAM.md): chosen, written
 * and activated through the real UI with two real photos and the TEST
 * provider, then opened as a stranger would. Covers the world's sender skin,
 * its composition, scene and finale, its media mount, drifting petals (and
 * their absence under reduced motion), the picker at 320 px, and that its
 * artwork never loads for another world.
 */
const MESSAGE = "Nino, this spring is for you — beneath the cherry blossoms.";
const PRINTS = ["print-a.jpg", "print-b.jpg"].map((f) => path.join(__dirname, "fixtures", f));

/** Image requests for the world's own artwork. */
function trackSakura(page: Page) {
  const seen: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/customer/sakura/") || r.url().includes("petals-sakura")) seen.push(new URL(r.url()).pathname);
  });
  return seen;
}

/** A fresh context in English (the site defaults to Georgian). */
async function enPage(browser: Browser, opts: BrowserContextOptions = {}) {
  const context = await browser.newContext({ locale: "en-US", ...opts });
  await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: test.info().project.use.baseURL! }]);
  return context.newPage();
}

test.use({ locale: "en-US" });
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL! }]);
});

test.describe.configure({ mode: "serial" });

test.describe("Sakura Dream", () => {
  let token: string;
  let cleanup: () => Promise<void>;

  test.beforeAll(async ({}, info) => {
    test.skip(info.project.name !== "desktop-chromium", "the group shares one greeting; phone viewports are set per test");
    const qr = await createAvailableQr();
    token = qr.publicToken;
    cleanup = qr.cleanup;
  });
  test.afterAll(async () => {
    await cleanup?.();
  });

  test("sender: the eighth world is chosen, written on washi and activated", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(`/g/${token}`);
    await page.getByTestId("start-greeting-button").click();
    await expect(page.getByTestId("theme-step")).toBeVisible();
    await page.getByTestId("theme-option-sakura-dream").click();
    await expect(page.getByTestId("theme-option-sakura-dream")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator('[data-testid="theme-hero"] .tw--sakura')).toBeVisible();
    await page.getByTestId("wizard-continue").click();

    await expect(page.getByTestId("create-step")).toHaveAttribute("data-composition", "sakura");
    await page.getByTestId("message-textarea").fill(MESSAGE);
    await page.getByTestId("media-input-photo").setInputFiles(PRINTS);
    await expect(page.getByTestId("media-ready-photo-0")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("media-ready-photo-1")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("wizard-continue").click();

    await expect(page.getByTestId("preview-watch")).toHaveAttribute("data-composition", "sakura");
    await page.getByTestId("preview-activate-cta").click();
    await expect(page.getByTestId("checkout-step")).toContainText("Sakura Dream");
    await page.getByTestId("checkout-consent").check();
    await page.getByTestId("checkout-consent-activation").check();
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("sender-success-banner")).toBeVisible({ timeout: 20_000 });
  });

  test("recipient (phone): envelope, world, washi prints, lantern finale and the closing letter", async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await enPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(`/g/${token}`);
    const reveal = page.getByTestId("greeting-renderer");
    await expect(reveal).toHaveAttribute("data-composition", "sakura");
    await expect(reveal).toContainText("Beneath the cherry blossoms, for you");
    await expect(page.locator(".sk-drift i")).toHaveCount(12);

    await page.getByTestId("greeting-tap-to-open").tap();
    const beat = page.getByTestId("greeting-message-beat");
    await expect(beat.locator(".tw--sakura")).toBeVisible({ timeout: 12_000 });
    await expect(beat.locator(".tw__message")).toHaveText(MESSAGE);
    await expect(beat.locator(".tw__lantern")).toHaveCount(2);
    await expect(beat.locator(".tw")).toHaveAttribute("data-scene", "rest", { timeout: 12_000 });

    for (let i = 0; i < 2; i++) {
      await page.getByTestId("greeting-continue").tap();
      await expect(page.getByTestId("greeting-photo-beat").locator('[data-frame="washi-mount"]')).toBeVisible();
    }
    await page.getByTestId("greeting-continue").tap();
    const ending = page.getByTestId("greeting-ending-beat");
    await expect(ending).toHaveAttribute("data-finale", "lantern-night");
    await expect(ending.locator(".tw")).toHaveAttribute("data-scene", "rest", { timeout: 12_000 });
    await expect(ending).toContainText("Until the blossoms return");
    await expect(page.getByTestId("greeting-closing-letter")).toContainText(MESSAGE);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("reduced motion: the world arrives at rest, no drifting petals, no film", async ({ browser }) => {
    const page = await enPage(browser, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await page.goto(`/g/${token}`);
    await expect(page.locator(".sk-drift")).toBeHidden();
    await page.getByTestId("greeting-tap-to-open").click();
    await expect(page.getByTestId("greeting-message-beat").locator(".tw--sakura")).toBeVisible();
    await expect(page.getByTestId("cinematic-interlude")).toHaveCount(0);
  });

  test("320 px: all eight worlds sit above the action", async ({ browser }) => {
    const qr = await createAvailableQr();
    try {
      const page = await enPage(browser, { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
      await page.goto(`/g/${qr.publicToken}`);
      await page.getByTestId("start-greeting-button").tap();
      await expect(page.getByTestId("theme-step")).toBeVisible();
      const action = (await page.getByTestId("wizard-continue").boundingBox())!;
      for (const key of ["luxury-vintage", "sakura-dream"]) {
        const box = (await page.getByTestId(`theme-option-${key}`).boundingBox())!;
        expect(box.y + box.height, `${key} is above the action`).toBeLessThanOrEqual(action.y);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
      }
      expect(action.y + action.height).toBeLessThanOrEqual(568);
    } finally {
      await qr.cleanup();
    }
  });

  test("another world never requests Sakura Dream's artwork", async ({ browser }) => {
    const qr = await createAvailableQr();
    try {
      const page = await enPage(browser);
      const seen = trackSakura(page);
      await page.goto(`/g/${qr.publicToken}`);
      await page.getByTestId("start-greeting-button").click();
      await page.getByTestId("theme-option-romantic").click();
      await page.getByTestId("wizard-continue").click();
      await expect(page.getByTestId("create-step")).toHaveAttribute("data-composition", "quiet-light");
      // The picker's small Sakura tile may fetch its 14 KB still and sprig; the full-size world art must not load.
      expect(seen.filter((p) => /dusk-1080|bough-900|washi-512|petals-sakura/.test(p))).toEqual([]);
    } finally {
      await qr.cleanup();
    }
  });
});

import path from "node:path";
import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { createAvailableQr } from "./fixtures";

/**
 * Create Your Own, the ninth world (docs/design/CREATE-YOUR-OWN.md): designed
 * in the Design Studio through the real UI (a curated start, own colours, an
 * uploaded background photo through the private media pipeline), written,
 * activated with the TEST provider, then opened as a stranger. The recipient
 * must receive exactly the design the sender previewed (parity of every
 * design token and choice the renderer applies).
 */
const MESSAGE = "Ana — every colour here was chosen for you.";
const PRINT = path.join(__dirname, "fixtures", "print-a.jpg");

async function enPage(browser: Browser, opts: BrowserContextOptions = {}) {
  const context = await browser.newContext({ locale: "en-US", ...opts });
  await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: test.info().project.use.baseURL! }]);
  return context.newPage();
}

/** Everything the renderer root takes from the design: its data-cy-* choices and --cy-* tokens. */
async function designSignature(page: Page) {
  return page.getByTestId("greeting-renderer").evaluate((el) => {
    const attrs = Object.fromEntries([...el.attributes].filter((a) => a.name.startsWith("data-cy-")).map((a) => [a.name, a.value]));
    const style = (el as HTMLElement).style;
    const vars = Object.fromEntries(
      [...Array(style.length).keys()].map((i) => style[i]!).filter((n) => n.startsWith("--cy-")).map((n) => [n, style.getPropertyValue(n).trim()]),
    );
    return { attrs, vars };
  });
}

test.use({ locale: "en-US" });
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL! }]);
});
test.describe.configure({ mode: "serial" });

test.describe("Create Your Own", () => {
  let token: string;
  let cleanup: () => Promise<void>;
  let senderSignature: Awaited<ReturnType<typeof designSignature>>;

  test.beforeAll(async ({}, info) => {
    test.skip(info.project.name !== "desktop-chromium", "the group shares one greeting; phone viewports are set per test");
    const qr = await createAvailableQr();
    token = qr.publicToken;
    cleanup = qr.cleanup;
  });
  test.afterAll(async () => {
    await cleanup?.();
  });

  test("sender: designs in the Studio (preset, colours, own photo), writes and activates", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(`/g/${token}`);
    await page.getByTestId("start-greeting-button").click();
    await page.getByTestId("theme-option-create-your-own").click();
    await expect(page.getByTestId("theme-option-create-your-own")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("wizard-continue")).toHaveText("Open the Design Studio");
    await page.getByTestId("wizard-continue").click();

    const studio = page.getByTestId("design-studio");
    await expect(studio).toBeVisible();
    // Nine guided steps, each reachable from the step bar.
    await expect(page.locator(".cy-step")).toHaveCount(9);
    const refine = async () => page.getByTestId("design-refine").locator("summary").click();
    const back = async () => {};

    await page.getByTestId("design-tab-inspiration").click();
    await page.getByTestId("design-preset-midnight-gold").click();
    await expect(page.getByTestId("design-save-status")).toHaveText(/Saved/, { timeout: 10_000 });
    await back();

    // Seal: a heart in a colour of the sender's own.
    await page.getByTestId("design-tab-seal").click();
    await page.getByTestId("design-seal-styles").locator('[data-value="deep-red"]').click();
    await refine();
    await page.getByTestId("design-seal-color-custom").click();
    await page.getByRole("dialog").getByRole("textbox").fill("b03a5b");
    await page.getByRole("dialog").getByRole("button", { name: "Apply" }).click();
    await back();

    // Letter: pale ink on pale paper is corrected for contrast.
    await page.getByTestId("design-tab-letter").click();
    await page.getByTestId("design-letter-own").locator('[data-value="ivory-sheet"]').click();
    await refine();
    await page.getByTestId("design-letter-paper").locator('[data-value="ivory"]').click();
    await page.getByTestId("design-letter-ink").locator('[aria-label="#f3e6c4"]').click();
    await expect(page.getByTestId("design-contrast-note")).toBeVisible();
    await back();

    // Background: the sender's own photograph (private media), then the film of butterflies.
    await page.getByTestId("design-tab-background").click();
    await refine();
    await page.getByTestId("design-bg-kind").locator('[data-value="photo"]').click();
    await page.getByTestId("design-photo-input").setInputFiles(PRINT);
    await expect(page.getByTestId("design-photo-adjust")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".cy-preview .cy-room__photo")).toHaveAttribute("src", /\/storage\/v1\/object\/sign\//);
    await back();
    await page.getByTestId("design-tab-opening").click();
    await page.getByTestId("design-opening-effect").locator('[data-value="butterflies"]').click();
    await expect(page.getByTestId("design-save-status")).toHaveText(/Saved/, { timeout: 10_000 });

    // Saved on the server: a reload brings the same design back.
    await page.reload();
    await expect(page.getByTestId("design-studio")).toBeVisible();
    await expect(page.locator(".cy-studio")).toHaveAttribute("data-cy-bg", "photo");
    await page.getByTestId("design-tab-opening").click();
    await expect(page.getByTestId("design-opening-effect").locator('[data-value="butterflies"]')).toHaveAttribute("aria-checked", "true");
    await back();

    await page.getByTestId("design-finish").click();
    await expect(page.getByTestId("create-step")).toHaveAttribute("data-composition", "studio");
    await page.getByTestId("message-textarea").fill(MESSAGE);
    await page.getByTestId("wizard-continue").click();

    await expect(page.getByTestId("preview-watch")).toHaveAttribute("data-composition", "studio");
    await expect(page.getByTestId("preview-watch")).toHaveAttribute("data-cy-bg", "photo");
    // The sender's "See it as the recipient": the real renderer — record what it applies.
    await page.getByTestId("preview-watch").click();
    await expect(page.getByTestId("greeting-renderer")).toHaveAttribute("data-composition", "studio");
    senderSignature = await designSignature(page);
    expect(senderSignature.attrs["data-cy-bg"]).toBe("photo");
    expect(senderSignature.vars["--cx-seal-mid"] ?? senderSignature.vars["--cy-seal"]).toBe("#b03a5b");
    await page.getByTestId("preview-close").click();

    await page.getByTestId("preview-activate-cta").click();
    await expect(page.getByTestId("checkout-step")).toContainText("Create Your Own");
    await page.getByTestId("checkout-consent").check();
    await page.getByTestId("checkout-consent-activation").check();
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("sender-success-banner")).toBeVisible({ timeout: 20_000 });
  });

  test("recipient (phone): exactly the sender's design — photo, seal, film, world and closing", async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await enPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(`/g/${token}`);
    const reveal = page.getByTestId("greeting-renderer");
    await expect(reveal).toHaveAttribute("data-composition", "studio");
    expect(await designSignature(page)).toEqual(senderSignature);
    // The background is the private photo, signed for this view (never a stored URL).
    await expect(page.locator(".cy-room__photo")).toHaveAttribute("src", /\/storage\/v1\/object\/sign\//);
    // The photographed wax seal, recoloured to the sender's colour.
    await expect(reveal).toHaveAttribute("data-cy-seal-finish", /classic|metallic|matte/);

    await page.getByTestId("greeting-tap-to-open").tap();
    const beat = page.getByTestId("greeting-message-beat");
    await expect(beat.locator(".tw--studio")).toBeVisible({ timeout: 15_000 });
    await expect(beat.locator(".tw__message")).toHaveText(MESSAGE);
    await expect(beat.locator(".tw")).toHaveAttribute("data-scene", "rest", { timeout: 12_000 });
    // Readable: the ink the renderer uses meets 4.5:1 on the paper whatever was picked.
    const inkOk = await beat.locator(".tw__message").evaluate((el) => {
      const lum = (c: string) => {
        const [r, g, b] = c.match(/\d+/g)!.slice(0, 3).map((v) => {
          const s = Number(v) / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const ink = lum(getComputedStyle(el).color);
      const paper = lum(getComputedStyle(el.closest(".tw__card")!).backgroundColor);
      const [hi, lo] = [Math.max(ink, paper), Math.min(ink, paper)];
      return (hi + 0.05) / (lo + 0.05);
    });
    expect(inkOk).toBeGreaterThanOrEqual(4.5);

    await page.getByTestId("greeting-continue").tap();
    const ending = page.getByTestId("greeting-ending-beat");
    await expect(ending).toHaveAttribute("data-finale", "studio-close");
    await expect(ending.locator(".cy__atmo")).toHaveAttribute("data-atmosphere", "starlit");
    await expect(page.getByTestId("greeting-closing-letter")).toContainText(MESSAGE, { timeout: 12_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("reduced motion: no drifting particles, no film", async ({ browser }) => {
    const page = await enPage(browser, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await page.goto(`/g/${token}`);
    await page.getByTestId("greeting-tap-to-open").click();
    await expect(page.getByTestId("greeting-message-beat").locator(".tw--studio")).toBeVisible();
    await expect(page.getByTestId("cinematic-interlude")).toHaveCount(0);
    await page.getByTestId("greeting-continue").click();
    await expect(page.locator(".cy-drift").first()).toBeHidden();
  });

  test("320 px: all nine choices sit above the action", async ({ browser }) => {
    const qr = await createAvailableQr();
    try {
      const page = await enPage(browser, { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
      await page.goto(`/g/${qr.publicToken}`);
      await page.getByTestId("start-greeting-button").tap();
      const action = (await page.getByTestId("wizard-continue").boundingBox())!;
      const box = (await page.getByTestId("theme-option-create-your-own").boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(action.y);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(action.y + action.height).toBeLessThanOrEqual(568);
    } finally {
      await qr.cleanup();
    }
  });
});

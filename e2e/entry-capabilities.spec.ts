import { test, expect } from "@playwright/test";
import { createAvailableQr } from "./fixtures";

/**
 * Screen #1's "Your greeting can hold" strip: five capabilities (message,
 * photos, video, voice, music) in one perforated strip, in both locales and
 * down to a 320 px phone — every label fully visible (no ellipsis), every
 * cell the same width, and music naming its providers to assistive tech.
 */
const SHOTS = process.env.ENTRY_SHOTS_DIR;
const widths = [320, 360, 375, 390, 412, 430, 768, 1280];

test.describe("Sender entry: capability strip", () => {
  test.setTimeout(900_000);
  let publicToken: string;
  let cleanup: () => Promise<void>;
  test.beforeAll(async () => {
    // ENTRY_TOKEN: reuse an existing AVAILABLE card (read-only visit) when the
    // local database is too slow to seed one.
    if (process.env.ENTRY_TOKEN) {
      publicToken = process.env.ENTRY_TOKEN;
      cleanup = async () => {};
      return;
    }
    const qr = await createAvailableQr();
    publicToken = qr.publicToken;
    cleanup = qr.cleanup;
  });
  test.afterAll(async () => cleanup?.());

  for (const locale of ["en", "ka"] as const) {
    test(`${locale}: five items, balanced and untruncated at every width`, async ({ browser }) => {
      const context = await browser.newContext({ locale: locale === "ka" ? "ka-GE" : "en-US" });
      await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: test.info().project.use.baseURL! }]);
      const page = await context.newPage();
      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await page.goto(`/g/${publicToken}`, { timeout: 90_000 });
        const row = page.getByTestId("content-type-row");
        await expect(row).toBeVisible({ timeout: 60_000 });
        const items = row.locator("li");
        await expect(items).toHaveCount(5);
        await expect(items.nth(4)).toContainText(locale === "ka" ? "მუსიკა" : "Music");
        await expect(items.nth(4)).toContainText(locale === "ka" ? "Spotify ან YouTube" : "Spotify or YouTube");
        await expect(items.nth(4).locator("svg")).toHaveCount(1);
        const m = await row.evaluate((ul) => {
          const lis = [...ul.querySelectorAll("li")];
          return {
            cellWidths: lis.map((li) => Math.round(li.getBoundingClientRect().width * 10) / 10),
            truncated: lis.map((li) => li.querySelector<HTMLElement>(".cx-keepsake__label")!).filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent),
            iconSizes: lis.map((li) => li.querySelector("svg")!.getAttribute("width")),
            rowRight: ul.getBoundingClientRect().right,
            docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        console.log(locale, width, JSON.stringify(m));
        expect(m.truncated, `truncated at ${width}`).toEqual([]);
        expect(new Set(m.iconSizes).size).toBe(1);
        expect(Math.max(...m.cellWidths) - Math.min(...m.cellWidths)).toBeLessThan(1);
        expect(m.docOverflow).toBeLessThanOrEqual(0);
        if (SHOTS) {
          await page.waitForTimeout(700);
          await row.screenshot({ path: `${SHOTS}/strip-${locale}-${width}.png` });
          if ([320, 390, 1280].includes(width)) await page.screenshot({ path: `${SHOTS}/page-${locale}-${width}.png` });
        }
      }
      await context.close();
    });
  }
});

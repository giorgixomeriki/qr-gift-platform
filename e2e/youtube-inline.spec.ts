import { test, expect, webkit, devices, type Page } from "@playwright/test";
import { createAvailableQr } from "./fixtures";

/**
 * YOUTUBE_EMBED_ENABLED=1: "Play here" opens the official YouTube player inside
 * the greeting — sender preview (song added in the same session, no reload: the
 * 8ede6b3 bug) and recipient view, on iPhone WebKit. Real playback is checked in
 * the player frame; only our origin may reach YouTube as Referer.
 *
 *   PW_MATCH=youtube-inline YOUTUBE_EMBED=1 E2E_PORT=3982 npx playwright test -c playwright.music.config.ts --project=iphone-webkit
 */
const VID = "dQw4w9WgXcQ";

async function walkToMusicBeat(page: Page) {
  await page.getByTestId("greeting-tap-to-open").click();
  for (let i = 0; i < 12; i++) {
    if (await page.getByTestId("greeting-music-beat").isVisible()) return;
    const next = page.getByTestId("greeting-continue");
    await expect(next).toBeEnabled({ timeout: 15_000 });
    await next.click();
  }
  throw new Error("music beat never arrived");
}

/** Taps Play here, then YouTube's own play button; the frame's <video> must advance. */
async function playInline(page: Page, token: string) {
  const beat = page.getByTestId("greeting-music-beat");
  const referers: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).hostname.endsWith("youtube.com")) referers.push(r.headers()["referer"] ?? "");
  });
  await expect(beat.getByTestId("music-listen")).toBeVisible(); // external fallback kept
  await beat.getByTestId("music-play-here").click();
  const iframe = beat.getByTestId("music-embed");
  await expect(iframe).toHaveAttribute("src", new RegExp(`^https://www\\.youtube\\.com/embed/${VID}\\?`));
  const box = (await iframe.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(200);
  const frame = page.frameLocator('[data-testid="music-embed"]');
  // No autoplay: nothing plays until the viewer taps YouTube's own button.
  await frame.locator(".ytmCuedOverlayPlayButton, .ytp-large-play-button").first().click({ timeout: 30_000 });
  await expect
    .poll(async () => frame.locator("video").evaluate((v) => (v as HTMLVideoElement).currentTime).catch(() => 0), { timeout: 45_000 })
    .toBeGreaterThan(0.5);
  expect(page.url()).toContain(`/g/${token}`); // never navigated away
  expect(referers.length).toBeGreaterThan(0);
  for (const r of referers) expect(r).not.toContain(token);
}

test("sender preview + recipient: Play here plays the official YouTube player inline (iPhone WebKit)", async ({}, info) => {
  test.setTimeout(420_000);
  const base = info.project.use.baseURL!;
  const qr = await createAvailableQr();
  const browser = await webkit.launch();
  try {
    const sender = await browser.newContext({ ...devices["iPhone 14"], baseURL: base, reducedMotion: "reduce" });
    await sender.addCookies([{ name: "NEXT_LOCALE", value: "en", url: base }]);
    const page = await sender.newPage();
    await page.goto(`/g/${qr.publicToken}`);
    await expect(async () => {
      if (await page.getByTestId("start-greeting-button").isVisible()) await page.getByTestId("start-greeting-button").click();
      await expect(page.getByTestId("theme-option-romantic")).toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 90_000 });
    await expect(async () => {
      await page.getByTestId("theme-option-romantic").click();
      await page.getByTestId("wizard-continue").click();
      await expect(page.getByTestId("create-step")).toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 90_000 });
    await page.getByTestId("music-add").click();
    await page.getByTestId("music-input").fill(`https://www.youtube.com/watch?v=${VID}`);
    await page.getByTestId("music-save").click();
    await expect(page.getByTestId("music-saved")).toHaveAttribute("data-provider", "youtube");
    await page.getByTestId("message-textarea").fill("Inline player check");
    // No reload: the song was added in this session (the reported bug).
    await expect(async () => {
      await page.getByTestId("wizard-continue").click();
      await expect(page.getByTestId("preview-step")).toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 60_000 });
    await page.getByTestId("preview-watch").click();
    await walkToMusicBeat(page);
    await playInline(page, qr.publicToken);
    await page.getByTestId("greeting-music-beat").screenshot({ path: "test-results/youtube-inline-sender-preview.png" });
    await page.getByTestId("preview-close").click();
    await page.getByTestId("preview-activate-cta").click();
    await page.getByTestId("checkout-consent").check();
    await page.getByTestId("checkout-consent-activation").check();
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("sender-success-banner")).toBeVisible({ timeout: 20_000 });

    const rctx = await browser.newContext({ ...devices["iPhone 14"], baseURL: base, reducedMotion: "reduce" });
    await rctx.addCookies([{ name: "NEXT_LOCALE", value: "en", url: base }]);
    const r = await rctx.newPage();
    await r.goto(`/g/${qr.publicToken}`);
    await walkToMusicBeat(r);
    await playInline(r, qr.publicToken);
    await r.getByTestId("greeting-music-beat").screenshot({ path: "test-results/youtube-inline-recipient.png" });
  } finally {
    await browser.close();
    await qr.cleanup();
  }
});

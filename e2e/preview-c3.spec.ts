import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { analyticsEventsOf, commercialStateOf, createAvailableQr } from "./fixtures";

/**
 * "See it as the recipient" plays the same C3 opening as the public recipient page (one shared hook,
 * c3-opening.tsx): petals, the memory galaxy of the sender's own photos, the letter, skip, reduced motion
 * and its notice. The preview stays a draft preview: no activation, no order, no recipient analytics.
 */
const THEMES = ["romantic", "birthday", "wedding", "celebration", "elegant", "minimal", "luxury-vintage"] as const;
const PHOTOS = [1, 2, 3].map((i) => fs.readFileSync(path.join(__dirname, `../public/lab/cinematic/photo-${i}.jpg`)));

let cleanups: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  await Promise.all(cleanups.map((c) => c()));
  cleanups = [];
});

async function toWatch(page: Page, theme: (typeof THEMES)[number], photos: number) {
  const qr = await createAvailableQr();
  cleanups.push(qr.cleanup);
  await page.goto(`/g/${qr.publicToken}`);
  await page.getByTestId("start-greeting-button").click();
  await expect(page.getByTestId("theme-step")).toBeVisible();
  await page.getByTestId(`theme-option-${theme}`).click();
  await expect(page.getByTestId(`theme-option-${theme}`)).toHaveAttribute("aria-checked", "true");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("wizard-continue").click();
  await page.getByTestId("message-textarea").fill("ჩემო ძვირფასო, ეს წერილი შენთვისაა.");
  if (photos) {
    await page.getByTestId("media-input-photo").setInputFiles(PHOTOS.slice(0, photos).map((buffer, i) => ({ name: `p${i + 1}.jpg`, mimeType: "image/jpeg", buffer })));
    await expect(page.locator("[data-testid^=media-ready-]")).toHaveCount(photos, { timeout: 30_000 });
  }
  await page.getByTestId("wizard-continue").click();
  await expect(page.getByTestId("preview-step")).toBeVisible();
  await page.getByTestId("preview-watch").click();
  await expect(page.getByTestId("greeting-tap-to-open")).toBeVisible();
  await expect(page.locator("[data-testid=preview-watch], .reveal[data-mode=preview]").first()).toBeVisible();
  // Draft auto-saves settle first; from the tap on, the preview must not touch the server.
  await page.waitForLoadState("networkidle");
  const before = await analyticsEventsOf(qr.publicToken);
  const calls: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin === new URL(page.url()).origin && (r.method() !== "GET" || r.headers()["rsc"] || u.pathname.startsWith("/api") || u.pathname.startsWith("/g/"))) {
      // Pre-existing and unrelated to the opening: the wizard re-saves the draft's own message (and the page then
      // refreshes its draft). Anything else from the preview is a side effect.
      const body = r.postData() ?? "";
      const draftSave = r.method() === "POST" && body.includes("ჩემო ძვირფასო");
      const draftRefresh = r.method() === "GET" && !!r.headers()["rsc"];
      if (!draftSave && !draftRefresh) calls.push(`${r.method()} ${u.pathname} ${body.slice(0, 80)}`);
    }
  });
  return { token: qr.publicToken, before, calls };
}

async function noSideEffects(token: string, before: string[], calls: string[]) {
  expect(calls).toEqual([]);
  // Only the sender's own draft page renders may add scans; never a recipient, play, activation or payment event.
  const added = (await analyticsEventsOf(token)).slice(before.length);
  expect(added.filter((e) => e !== "QR_SCANNED")).toEqual([]);
  const state = await commercialStateOf(token);
  expect(state.greeting).toBe("DRAFT");
  expect(state.qr).not.toBe("ACTIVE");
  expect(state.orders).toEqual([]);
}

test.describe("Preview parity: C3 in See it as the recipient", () => {
  test.skip(({ isMobile }) => !isMobile, "phone flow; one project is enough");

  for (const theme of THEMES) {
    for (const photos of [0, 3]) {
      test(`${theme}, ${photos} photos: petals, ${photos ? "galaxy, " : ""}letter — and nothing recorded`, async ({ page }) => {
        const { token, before, calls } = await toWatch(page, theme, photos);
        await expect(page.getByTestId("motion-notice")).toHaveCount(0);
        await page.getByTestId("greeting-tap-to-open").click();
        const film = page.getByTestId("cinematic-interlude");
        await expect(film).toBeVisible();
        await expect(film).toHaveAttribute("data-variant", "C3");
        if (photos) await expect(page.getByTestId("memory-galaxy")).toBeVisible({ timeout: 6000 });
        await expect(page.getByTestId("greeting-message-beat")).toBeVisible({ timeout: 6000 });
        await expect(film).toHaveCount(0, { timeout: 4000 });
        const m = await page.evaluate(() => (window as unknown as { __cinematic?: { variant: string; quality: string; skipped: boolean }[] }).__cinematic?.[0]);
        expect(m?.variant).toBe("C3");
        expect(m?.skipped).toBe(false);
        await expect(page.getByTestId("preview-close")).toBeVisible();
        await noSideEffects(token, before, calls);
      });
    }
  }

  test("skip goes straight to the letter", async ({ page }) => {
    const { token, before, calls } = await toWatch(page, "romantic", 3);
    await page.getByTestId("greeting-tap-to-open").click();
    await page.getByTestId("cinematic-skip").click();
    await expect(page.getByTestId("greeting-message-beat")).toBeVisible({ timeout: 2000 });
    await expect(page.getByTestId("cinematic-interlude")).toHaveCount(0, { timeout: 2000 });
    await noSideEffects(token, before, calls);
  });

  test("reduced motion: the notice, then the letter at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { token, before, calls } = await toWatch(page, "luxury-vintage", 3);
    const note = page.getByTestId("motion-notice");
    await expect(note).toBeVisible();
    await note.locator("summary").click();
    await expect(note.locator("dd")).toHaveCount(2);
    await page.getByTestId("greeting-tap-to-open").click();
    await expect(page.getByTestId("greeting-message-beat")).toBeVisible({ timeout: 1500 });
    await expect(page.getByTestId("motion-notice")).toHaveCount(0);
    await expect(page.getByTestId("memory-galaxy")).toHaveCount(0);
    await noSideEffects(token, before, calls);
  });
});

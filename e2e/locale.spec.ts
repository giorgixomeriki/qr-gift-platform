import { test, expect } from "@playwright/test";
import { createAvailableQr } from "./fixtures";

test.describe("KA/EN locale switching", () => {
  let publicToken: string;
  let cleanup: () => Promise<void>;

  test.beforeAll(async () => {
    const qr = await createAvailableQr();
    publicToken = qr.publicToken;
    cleanup = qr.cleanup;
  });

  test.afterAll(async () => {
    await cleanup();
  });

  test("switching language re-renders the page and the choice survives a reload", async ({ page }) => {
    await page.goto(`/g/${publicToken}`);
    // No locale cookie yet: Georgian regardless of the browser's
    // Accept-Language (Chromium sends en-US) — the product default.
    await expect(page.getByTestId("sender-entry")).toContainText("აალაპარაკე ეს საჩუქარი");
    // A brief settle: each locale switch is a Server Action (cookie write +
    // revalidatePath) followed by an RSC re-render — under `next dev`'s
    // on-demand compilation, firing the next action immediately can race an
    // in-flight recompile (observed directly: a transient Next.js dev-only
    // "clientReferenceManifest" invariant). Not a concern under a production
    // build, which has no on-demand compilation to race.
    await page.waitForTimeout(500);

    await page.getByTestId("locale-en").click();
    await expect(page.getByTestId("sender-entry")).toContainText("Make this gift speak");

    // A fresh navigation (not client-side back/forward) proves the choice was
    // persisted server-side (the NEXT_LOCALE cookie), not just client state.
    await page.goto(`/g/${publicToken}`);
    await expect(page.getByTestId("sender-entry")).toContainText("Make this gift speak");

    await page.getByTestId("locale-ka").click();
    await expect(page.getByTestId("sender-entry")).toContainText("აალაპარაკე ეს საჩუქარი");
  });
});

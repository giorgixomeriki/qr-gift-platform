import { test, expect } from "@playwright/test";
import { createThrowawayAdmin, logIn, signInAdminWithMfa } from "./admin-session";

/**
 * Admin → Marketplace orders through the real admin UI (migrations 0034/0037).
 * Targeted, not part of a release-blocking full run: it needs a server started
 * with MARKETPLACE_ORDERS_ENABLED=1, MARKETPLACE_FIVERR_ENABLED=1 and
 * MARKETPLACE_MANUAL_ENABLED=1 and Etsy/Gumroad/Payhip unset (set
 * E2E_MARKETPLACE=1 to opt in). verify:marketplace covers the service and the
 * database exhaustively; this proves the screens and their authorization.
 */
test.use({ locale: "en-US" });
test.skip(process.env.E2E_MARKETPLACE !== "1", "needs a server with only the Fiverr and manual channels on (E2E_MARKETPLACE=1)");

const ref = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();

test.describe("Admin marketplace (Fiverr + manual on, Etsy off)", () => {
  let admin: Awaited<ReturnType<typeof createThrowawayAdmin>>;

  test.beforeEach(async ({ context, baseURL }) => {
    admin = await createThrowawayAdmin();
    await context.addCookies([{ name: "NEXT_LOCALE", value: "en", url: baseURL! }]);
  });
  test.afterEach(async () => {
    await admin.cleanup();
  });

  test("signed out or password-only: the page is not reachable", async ({ page }) => {
    await page.goto("/admin/marketplace");
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByTestId("admin-marketplace-page")).toHaveCount(0);

    await logIn(page, "/admin/login", admin.email, admin.password);
    await page.waitForURL(/\/admin\/mfa/);
    await page.goto("/admin/marketplace");
    await expect(page).toHaveURL(/\/admin\/(mfa|login)/);
    await expect(page.getByTestId("admin-marketplace-page")).toHaveCount(0);
  });

  test("records and verifies Fiverr and manual orders; Etsy stays closed", async ({ page }) => {
    await signInAdminWithMfa(page, admin.email, admin.password);
    await page.goto("/admin/marketplace");
    await expect(page.getByTestId("admin-marketplace-page")).toBeVisible();

    // Only the switched-on channels are offered.
    const options = await page.getByTestId("mp-marketplace").locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(options).toEqual(["FIVERR", "MANUAL"]);

    // A forged ETSY submission is refused by the server action.
    await page.getByTestId("mp-marketplace").evaluate((s) => {
      const o = document.createElement("option");
      o.value = "ETSY";
      s.appendChild(o);
      (s as HTMLSelectElement).value = "ETSY";
    });
    await page.getByTestId("mp-receipt").fill("3456789012");
    await page.getByTestId("mp-listing").fill("e2e-listing");
    await page.getByTestId("mp-amount").fill("15.00");
    await page.getByTestId("mp-record").click();
    await expect(page).toHaveURL(/error=channel_disabled/);

    // Wrong format for Fiverr.
    await page.getByTestId("mp-marketplace").selectOption("FIVERR");
    await page.getByTestId("mp-receipt").fill("3456789012");
    await page.getByTestId("mp-listing").fill("e2e-listing");
    await page.getByTestId("mp-amount").fill("15.00");
    await page.getByTestId("mp-record").click();
    await expect(page).toHaveURL(/error=id_format/);

    // A Fiverr order, pasted with "#" and lower case, with its fee.
    const fo = `FO${ref()}`;
    await page.getByTestId("mp-marketplace").selectOption("FIVERR");
    await page.getByTestId("mp-receipt").fill(`#${fo.toLowerCase()}`);
    await page.getByTestId("mp-listing").fill("e2e-listing");
    await page.getByTestId("mp-amount").fill("25.00");
    await page.getByTestId("mp-fee").fill("5.00");
    await page.getByTestId("mp-record").click();
    await expect(page).toHaveURL(/\/admin\/marketplace\/[0-9a-f-]{36}\?notice=recorded/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(fo);
    await expect(page.getByTestId("mp-fee-panel")).toHaveCount(0);
    await expect(page.getByTestId("mp-payment-method")).toHaveCount(0);
    const fiverrUrl = page.url().split("?")[0]!;

    // The same order again (other case) is a duplicate.
    await page.goto("/admin/marketplace");
    await page.getByTestId("mp-marketplace").selectOption("FIVERR");
    await page.getByTestId("mp-receipt").fill(fo.toLowerCase());
    await page.getByTestId("mp-listing").fill("e2e-listing");
    await page.getByTestId("mp-amount").fill("25.00");
    await page.getByTestId("mp-record").click();
    await expect(page).toHaveURL(/error=duplicate/);

    // Verify the Fiverr order.
    await page.goto(fiverrUrl);
    await page.getByTestId("mp-checked-in").selectOption("SELLER_PANEL");
    await page.getByLabel("The order is paid and not canceled").check();
    await page.getByLabel("The order reference and amount match this record").check();
    await page.getByRole("button", { name: "Mark as verified" }).click();
    await expect(page).toHaveURL(/notice=verified/);
    await expect(page.getByTestId("mp-editor")).toBeVisible();

    // A manual order: must say how it was paid; fee recorded later, once.
    const man = `MAN-E2E-${ref().slice(0, 6)}`;
    await page.goto("/admin/marketplace");
    await page.getByTestId("mp-marketplace").selectOption("MANUAL");
    await page.getByTestId("mp-receipt").fill(man.toLowerCase());
    await page.getByTestId("mp-listing").fill("e2e-manual");
    await page.locator('input[name="currency"]').fill("GEL");
    await page.getByTestId("mp-amount").fill("40.00");
    await page.getByTestId("mp-record").click();
    await expect(page).toHaveURL(/notice=recorded/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(man);
    await page.getByTestId("mp-fee-input").fill("1.20");
    await page.getByRole("button", { name: "Record fee" }).click();
    await expect(page).toHaveURL(/notice=fee/);
    await expect(page.getByTestId("mp-fee-panel")).toHaveCount(0);
    await page.getByTestId("mp-payment-method").selectOption("BANK_TRANSFER");
    await page.getByTestId("mp-checked-in").selectOption("BANK_STATEMENT");
    await page.getByLabel("The order is paid and not canceled").check();
    await page.getByLabel("The order reference and amount match this record").check();
    await page.getByRole("button", { name: "Mark as verified" }).click();
    await expect(page).toHaveURL(/notice=verified/);

    // Reporting per channel and currency; filter.
    await page.goto("/admin/marketplace");
    await expect(page.getByTestId("marketplace-summary")).toContainText("Fiverr · USD");
    await expect(page.getByTestId("marketplace-summary")).toContainText("Manual · GEL");
    await expect(page.getByTestId("marketplace-monthly")).toBeVisible();
    await page.goto("/admin/marketplace?marketplace=MANUAL");
    const rows = page.getByTestId("mp-row");
    await expect(rows.first()).toBeVisible();
    for (const t of await rows.allInnerTexts()) expect(t).toContain("Manual");
  });
});

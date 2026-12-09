import { test, expect } from "@playwright/test";
import { createAvailableQr, moneyTrailFor } from "./fixtures";

/**
 * The core money-path scenario: scan -> wizard -> TEST checkout -> recipient
 * reveal. Deliberately skips the media step's actual uploads (all slots are
 * optional; real file-upload coverage against local Storage is a larger,
 * separate investment better suited to its own spec) and focuses on proving
 * the whole state machine — QR AVAILABLE -> DRAFT -> ACTIVE — actually works
 * end to end through the real UI, not just at the service-layer (which the
 * verify:*.ts scripts already cover exhaustively).
 */
test.describe("Sender greeting creation -> TEST checkout -> recipient reveal", () => {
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

  test("full sender journey activates the greeting and the sender sees their own success banner", async ({ page }) => {
    await page.goto(`/g/${publicToken}`);
    await expect(page.getByTestId("sender-entry")).toBeVisible();

    await page.getByTestId("start-greeting-button").click();
    await expect(page.getByTestId("theme-step")).toBeVisible();

    await page.getByTestId("theme-option-minimal").click();
    await page.getByTestId("wizard-continue").click();

    await expect(page.getByTestId("message-textarea")).toBeVisible();
    // Message and media are one Create screen; every media slot is optional.
    await expect(page.getByTestId("media-step")).toBeVisible();
    await page.getByTestId("message-textarea").fill("This is an automated end-to-end test greeting.");
    await page.getByTestId("wizard-continue").click();

    // The Preview screen; "See it as the recipient" opens the real renderer.
    await expect(page.getByTestId("preview-step")).toBeVisible();
    await page.getByTestId("preview-watch").click();

    // Preview renders the SAME reveal sequence a recipient would see —
    // "preview-sender-controls" (the activate button) only appears at the
    // final "ending" beat, by design, not as soon as the step mounts. With no
    // photos/video/audio added, the sequence here is opening -> message -> ending.
    await page.getByTestId("greeting-tap-to-open").click();
    await expect(page.getByTestId("greeting-message-beat")).toBeVisible();
    await page.getByTestId("greeting-continue").click();

    await expect(page.getByTestId("preview-sender-controls")).toBeVisible();
    await page.getByTestId("preview-activate-cta").click();

    await expect(page.getByTestId("checkout-step")).toBeVisible();
    await expect(page.getByTestId("checkout-amount")).toBeVisible();
    await expect(page.getByTestId("checkout-link-contact")).toHaveAttribute("href", "/contact");
    await expect(page.getByTestId("checkout-country")).toHaveCount(process.env.MERCHANT_LEGAL_NAME_KA ? 1 : 0);
    // Registered ID / legal address follow the same publication gates as the legal pages.
    const published = (gate: string, value?: string) => (process.env.MERCHANT_LEGAL_NAME_KA && value && process.env[gate] === "owner-approved" ? 1 : 0);
    await expect(page.getByTestId("checkout-id-code")).toHaveCount(published("MERCHANT_PUBLISH_ID_CODE", process.env.MERCHANT_ID_CODE));
    await expect(page.getByTestId("checkout-legal-address")).toHaveCount(published("MERCHANT_PUBLISH_LEGAL_ADDRESS", process.env.MERCHANT_LEGAL_ADDRESS_KA));
    await expect(page.getByTestId("checkout-currency")).toBeVisible();
    // No payment before explicit agreement to the terms.
    await expect(page.getByTestId("checkout-consent")).not.toBeChecked();
    await expect(page.getByTestId("checkout-consent-activation")).not.toBeChecked();
    // Pay without consent starts nothing: both rows turn red, the localized
    // message appears, and the page stays on checkout with the boxes unticked.
    await expect(page.getByTestId("checkout-consent-error")).toHaveCount(0);
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("checkout-consent-error")).toHaveText("გადახდის გასაგრძელებლად აუცილებელია თანხმობის მონიშვნა.");
    await expect(page.getByTestId("checkout-consent-row")).toHaveAttribute("data-invalid", "true");
    await expect(page.getByTestId("checkout-consent-activation-row")).toHaveAttribute("data-invalid", "true");
    await expect(page.getByTestId("checkout-consent")).toBeFocused();
    await expect(page.getByTestId("checkout-consent")).not.toBeChecked();
    await expect(page.getByTestId("checkout-step")).toBeVisible();
    await page.getByTestId("checkout-consent").check();
    // Ticking a box clears its own highlight at once; the other stays red with the message.
    await expect(page.getByTestId("checkout-consent-row")).not.toHaveAttribute("data-invalid");
    await expect(page.getByTestId("checkout-consent-activation-row")).toHaveAttribute("data-invalid", "true");
    // Terms alone are not enough: the immediate-activation consent is separate and also required.
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("checkout-consent-activation")).toBeFocused();
    await expect(page.getByTestId("checkout-step")).toBeVisible();
    await page.getByTestId("checkout-consent-activation").check();
    await expect(page.getByTestId("checkout-consent-error")).toHaveCount(0);
    await expect(page.getByTestId("checkout-consent-activation-row")).not.toHaveAttribute("data-invalid");
    await page.getByTestId("checkout-pay").click();

    // simulateTestPaymentAction succeeds -> full reload of /g/{token}, which
    // now resolves as ACTIVE and renders the recipient experience.
    await expect(page.getByTestId("greeting-renderer")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("sender-banner")).toBeVisible();

    // The money behind it, confirmed server-side: one PAID order attributed to
    // the card's partner, one succeeded charge for the order's amount, exactly
    // one commission booked to that partner, and the split adds up (30%).
    const trail = await moneyTrailFor(publicToken);
    expect(trail.orders).toHaveLength(1);
    const [order] = trail.orders;
    expect(order!.status).toBe("PAID");
    expect(order!.partner_id).toBe(trail.qrPartnerId);
    expect(order!.partner_commission_minor + order!.platform_share_minor).toBe(order!.gross_amount_minor);
    // The fixture partner's rate is 3000 bps; the split floors the commission (lib/payments/pricing.ts).
    expect(order!.partner_commission_minor).toBe(Math.floor((order!.gross_amount_minor * 3000) / 10000));
    expect(trail.payments.filter((p) => p.status === "SUCCEEDED")).toHaveLength(1);
    expect(trail.payments[0]!.amount_minor).toBe(order!.gross_amount_minor);
    expect(trail.ledger).toEqual([{ type: "COMMISSION_EARNED", amount_minor: order!.partner_commission_minor, partner_id: trail.qrPartnerId }]);
  });

  test("a genuine recipient (no edit-token cookie) sees the reveal but not the sender's own banner", async ({ browser }) => {
    // A separate, cookie-less browser context — the real "someone else opens
    // the same link" case, distinct from the sender revisiting their own tab.
    const recipientContext = await browser.newContext();
    const recipientPage = await recipientContext.newPage();
    await recipientPage.goto(`/g/${publicToken}`);

    await expect(recipientPage.getByTestId("greeting-renderer")).toBeVisible();
    await expect(recipientPage.getByTestId("sender-banner")).toHaveCount(0);

    await recipientPage.getByTestId("greeting-tap-to-open").click();
    await expect(recipientPage.getByTestId("greeting-message-beat")).toBeVisible();
    await recipientPage.getByTestId("greeting-continue").click();
    await expect(recipientPage.getByTestId("greeting-ending-beat")).toBeVisible();
    // The genuine recipient's ending is the chosen world closing with its finale (Minimal: full stop).
    await expect(recipientPage.getByTestId("greeting-ending-beat")).toHaveAttribute("data-finale", "full-stop");

    await recipientContext.close();
  });
});

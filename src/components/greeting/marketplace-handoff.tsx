"use client";

import { useTranslations } from "next-intl";

/**
 * Replaces the checkout for a marketplace greeting (migrations/0034): it was
 * paid on the marketplace, so there is nothing to pay here — the database
 * refuses a bank order for it anyway. QR STARR staff preview it and activate
 * it from Admin → Marketplace orders.
 */
export function MarketplaceHandoff({ onBackToPreview }: { onBackToPreview: () => void }) {
  const t = useTranslations("wizard.marketplace");
  return (
    <div className="flex flex-1 flex-col gap-4" data-testid="marketplace-handoff">
      <h1 className="sig-title">{t("title")}</h1>
      <p className="sig-sub">{t("body")}</p>
      <div>
        <button type="button" className="sig-ghost" onClick={onBackToPreview}>
          {t("back")}
        </button>
      </div>
    </div>
  );
}

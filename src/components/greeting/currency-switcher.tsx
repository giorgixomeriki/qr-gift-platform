"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SUPPORTED_CURRENCIES, CURRENCY_SYMBOL, type Currency, type CurrencySource } from "@/lib/currency/currency";
import { ensureTimeZoneCountryCookie } from "@/lib/currency/client";
import { setCurrencyPreferenceAction } from "@/lib/currency/actions";

/**
 * ₾ GEL / $ USD / € EUR pill for direct online gifts (same look as the
 * language pill, .lang-switch). Currency and language are independent: this
 * never touches the language and the language pill never touches this.
 *
 * Two modes:
 *   - `onSelect` given (checkout): the caller re-prices the order server-side;
 *   - otherwise (price pages): the choice is remembered server-side
 *     (cookie) and the page re-renders with the server's price for it.
 * Either way the amount always comes from the server, never from here.
 */
export function CurrencySwitcher({
  value,
  source,
  options = SUPPORTED_CURRENCIES,
  onSelect,
  disabled,
  className,
}: {
  value: Currency | string;
  /** How the server chose `value`; an automatic choice may be refined once by the browser's time zone. */
  source?: CurrencySource;
  options?: readonly Currency[];
  onSelect?: (currency: Currency) => void;
  disabled?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const t = useTranslations("currency");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // First visit: give the server the time-zone country hint, then let it
    // re-suggest once. Never after a manual choice or a host country header.
    const fresh = ensureTimeZoneCountryCookie();
    if (fresh && !onSelect && (source === "locale" || source === "default")) router.refresh();
  }, [onSelect, router, source]);

  function choose(next: Currency) {
    if (next === value) return;
    if (onSelect) return onSelect(next);
    startTransition(async () => {
      await setCurrencyPreferenceAction(next);
      router.refresh();
    });
  }

  return (
    <div role="group" aria-label={t("label")} aria-busy={pending || undefined} className={`lang-switch ${className ?? ""}`} data-testid="currency-switcher">
      {options.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => choose(c)}
          disabled={disabled || pending}
          aria-pressed={c === value}
          aria-label={t(`name.${c}`)}
          className="lang-switch__opt"
          data-testid={`currency-${c}`}
        >
          {CURRENCY_SYMBOL[c]} {c}
        </button>
      ))}
    </div>
  );
}

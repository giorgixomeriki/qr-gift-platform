"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { CheckoutSeller } from "@/lib/merchant/info";

/**
 * Who is selling, and the policies that apply — shown on the checkout screen
 * just before payment (Bank of Georgia / card-scheme practice: the merchant's
 * name and its terms, privacy and refund policy must be reachable from the
 * payment page; card schemes also expect the merchant's country there). The
 * seller lines appear only once the deployment has a real registered name
 * configured (MERCHANT_LEGAL_NAME_*); nothing is shown in its place otherwise.
 * The registered identification code and legal address (E-Commerce Law
 * Art. 4(1)(d), Consumer Protection Law Art. 5(1)(b)) follow the same
 * publication gates as the legal pages: they arrive here as null until the
 * owner's approval variable is set, and are then simply not rendered.
 * Links open in a new tab so the checkout is not lost.
 */
export function CheckoutLegal({
  seller,
  currency = null,
  vatStatus = null,
  className,
}: {
  seller: CheckoutSeller | null;
  /** The order's currency (server summary); GEL gets an explicit "Georgian lari (GEL)" line next to the ₾ sign. */
  currency?: string | null;
  /** Display only: the price itself always comes from the server (order snapshot). */
  vatStatus?: "NOT_REGISTERED" | "REGISTERED" | null;
  className?: string;
}) {
  const t = useTranslations("wizard.checkout.legal");
  return (
    <div className={className} data-testid="checkout-legal">
      <p data-testid="checkout-brand">
        <span className="font-medium">QR Starr</span>
        {seller && (
          <span data-testid="checkout-seller">
            {" · "}
            {t("seller")}: <span className="font-medium">{seller.name}</span>
          </span>
        )}
      </p>
      {seller?.idCode && (
        <p data-testid="checkout-id-code">
          {t("idCode")}: <span className="tabular-nums">{seller.idCode}</span>
        </p>
      )}
      {seller?.legalAddress && (
        <p data-testid="checkout-legal-address">
          {t("legalAddress")}: {seller.legalAddress}
        </p>
      )}
      {seller && <p data-testid="checkout-country">{t("country")}</p>}
      {currency === "GEL" && <p data-testid="checkout-currency">{t("currencyGel")}</p>}
      {(currency === "USD" || currency === "EUR") && <p data-testid="checkout-currency">{t(currency === "USD" ? "currencyUsd" : "currencyEur")}</p>}
      {vatStatus && <p data-testid="checkout-vat">{t(`vat.${vatStatus}`)}</p>}
      <p data-testid="checkout-age">{t("age")}</p>
      <p>
        {t("policies")} <PolicyLinks />
      </p>
    </div>
  );
}

function PolicyLinks() {
  const t = useTranslations("wizard.checkout.legal");
  const links = [
    { href: "/terms", label: t("terms"), testId: "checkout-link-terms" },
    { href: "/privacy", label: t("privacy"), testId: "checkout-link-privacy" },
    { href: "/delivery-and-refunds", label: t("refunds"), testId: "checkout-link-refunds" },
    { href: "/contact", label: t("contact"), testId: "checkout-link-contact" },
  ];
  return (
    <>
      {links.map((l, i) => (
        <span key={l.href}>
          {i > 0 && " · "}
          <a href={l.href} target="_blank" rel="noopener" className="underline underline-offset-2" data-testid={l.testId}>
            {l.label}
          </a>
        </span>
      ))}
    </>
  );
}

/**
 * The two consents a buyer gives before payment, both unticked by default:
 *   1. agreement to the Terms and the Delivery and Refunds policy, and
 *      acknowledgement of the Privacy Policy;
 *   2. the request for immediate activation and the acknowledgement that the
 *      right of withdrawal ends once the greeting is activated (digital
 *      content not on a physical medium).
 * onChange reports true only while both are ticked. The checkout screens
 * never start a payment without both: a Pay press without them bumps
 * `attempt` instead, and this component then scrolls to the first unticked
 * box, outlines every unticked one in red and shows a localized message.
 * Ticking a box clears its own highlight; the message goes once both are
 * ticked. Nothing here ever ticks a box. The server still refuses a payment
 * without both (acceptCheckoutTerms), recording them against the order.
 */
export function CheckoutConsent({ onChange, attempt = 0, className }: { onChange: (bothGiven: boolean) => void; attempt?: number; className?: string }) {
  const t = useTranslations("wizard.checkout.legal");
  const [terms, setTerms] = useState(false);
  const [activation, setActivation] = useState(false);
  const termsRef = useRef<HTMLInputElement>(null);
  const activationRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const showErrors = attempt > 0;
  const missing = showErrors && !(terms && activation);

  // Each refused Pay press (attempt increments) brings the first unticked box
  // into view and focuses it. Reads the inputs themselves, not state, so a
  // press made right after ticking never scrolls to a box that is now ticked.
  useEffect(() => {
    if (attempt === 0) return;
    const first = [termsRef.current, activationRef.current].find((input) => input && !input.checked);
    if (!first) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    first.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    first.focus({ preventScroll: true });
  }, [attempt]);

  const row = (invalid: boolean) =>
    [
      "-mx-2 flex items-start gap-2.5 rounded-lg border px-2 py-1.5 transition-colors",
      invalid ? "border-danger bg-danger-soft/60" : "border-transparent",
    ].join(" ");
  const box = "mt-0.5 size-5 shrink-0 accent-current";
  return (
    <div className={["flex flex-col gap-2", className].filter(Boolean).join(" ")} data-testid="checkout-consents">
      <label className={row(showErrors && !terms)} data-invalid={showErrors && !terms ? "true" : undefined} data-testid="checkout-consent-row">
        <input
          ref={termsRef}
          type="checkbox"
          className={box}
          checked={terms}
          required
          aria-invalid={showErrors && !terms ? true : undefined}
          aria-describedby={showErrors && !terms ? errorId : undefined}
          onChange={(e) => {
            setTerms(e.target.checked);
            onChange(e.target.checked && activation);
          }}
          data-testid="checkout-consent"
        />
        <span>{t("consent")}</span>
      </label>
      <label className={row(showErrors && !activation)} data-invalid={showErrors && !activation ? "true" : undefined} data-testid="checkout-consent-activation-row">
        <input
          ref={activationRef}
          type="checkbox"
          className={box}
          checked={activation}
          required
          aria-invalid={showErrors && !activation ? true : undefined}
          aria-describedby={showErrors && !activation ? errorId : undefined}
          onChange={(e) => {
            setActivation(e.target.checked);
            onChange(terms && e.target.checked);
          }}
          data-testid="checkout-consent-activation"
        />
        <span>{t("activationConsent")}</span>
      </label>
      {missing && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 font-medium text-danger" data-testid="checkout-consent-error">
          {t("consentRequired")}
        </p>
      )}
    </div>
  );
}

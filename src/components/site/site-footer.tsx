import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BrandLockup, Logo } from "@/components/ui/logo";
import { SITE_GROUPS, SITE_PAGES } from "@/lib/site/routes";
import { getSiteContext } from "./context";
import { MerchantDetails } from "./merchant-details";
import { MERCHANT_FIELDS, MERCHANT_FIELD_NAMES } from "@/lib/merchant/info";
import { DemoNotice } from "./demo";
import "./site-night.css";

/**
 * The site-wide footer for the public pages: links to every information page
 * and the merchant's registered details (Bank of Georgia expects both in the
 * footer). Until the required details are configured it says so in one line
 * and links to the contact page, instead of filling the footer with markers.
 */
/** `tone="night"`: every public page (styles: site-night.css). */
export async function SiteFooter({ tone }: { tone?: "night" } = {}) {
  const t = await getTranslations("site");
  const ctx = await getSiteContext();
  // A string, not a number: ICU would format 2026 as "2,026".
  const year = String(new Date().getUTCFullYear());

  return (
    <footer className={`mt-auto border-t border-line bg-sunken/60 pb-[var(--safe-bottom)] ${tone === "night" ? "site-night site-night--foot" : ""}`} data-testid="site-footer">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-page py-14 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div className="col-span-2 max-w-sm md:col-span-1">
          {tone === "night" ? <BrandLockup className="h-11 w-auto" variant="gold" /> : <Logo className="text-lg" />}
          <p className="mt-4 font-serif text-[1.0625rem] leading-relaxed text-ink-2">{t("footer.tagline")}</p>
        </div>
        {SITE_GROUPS.map((group) => (
          <nav key={group} aria-label={t(`footer.${group}`)}>
            <p className="text-eyebrow text-ink-3">{t(`footer.${group}`)}</p>
            <ul className="mt-3 space-y-1">
              {SITE_PAGES.filter((p) => p.group === group).map((p) => (
                <li key={p.href}>
                  <Link href={p.href} className="inline-flex min-h-9 items-center text-body-sm text-ink-2 transition-colors hover:text-ink" data-testid={`footer-link-${p.key}`}>
                    {t(`nav.${p.key}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-page py-8 text-body-sm text-ink-2 md:grid-cols-[1fr_auto] md:items-end">
          <section aria-label={t("footer.merchantHeading")}>
            <p className="text-eyebrow text-ink-3">{t("footer.merchantHeading")}</p>
            {ctx.merchant.mode === "demo" && (
              <div className="mt-3 max-w-2xl">
                <DemoNotice notice={ctx.labels.demo.notice} body={ctx.labels.demo.body} compact />
              </div>
            )}
            <div className="mt-3">
              {/* Confirmed details are shown as soon as they are set (unset rows are left out, never invented);
                  the "being finalised" note covers the period before any detail exists. */}
              {ctx.merchant.complete || MERCHANT_FIELD_NAMES.some((f) => MERCHANT_FIELDS[f].required && ctx.merchant.values[f] !== null) ? (
                <MerchantDetails ctx={ctx} compact />
              ) : (
                <p data-pending="merchant-details">
                  {t("footer.merchantPending")}{" "}
                  <Link href="/contact" className="font-medium text-ink underline decoration-ember/50 underline-offset-[3px] hover:decoration-ember">
                    {t("nav.contact")}
                  </Link>
                </p>
              )}
            </div>
            <p className="mt-3 text-ink-3">{t("footer.currency")}</p>
          </section>
          <p className="text-caption text-ink-3">{t("footer.copyright", { year })}</p>
        </div>
      </div>
    </footer>
  );
}

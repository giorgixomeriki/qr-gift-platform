"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { setLocaleAction } from "@/lib/i18n/actions";

const OPTIONS = [
  { locale: "ka", short: "ქარ", name: "ქართული" },
  { locale: "en", short: "EN", name: "English" },
] as const;

/**
 * Consumer-facing locale toggle (Phase 4 §6) — a sender or recipient may not
 * want the Georgian default (request.ts). A compact premium pill (styles:
 * .lang-switch in globals.css): a corner-of-screen affordance, not a
 * settings page. The choice persists for a year in the NEXT_LOCALE cookie.
 */
export function LocaleSwitcher({ className, tone = "default" }: { className?: string; tone?: "default" | "inverse" }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("common");
  const [pending, startTransition] = useTransition();

  function switchTo(next: "ka" | "en") {
    if (next === locale) return;
    startTransition(async () => {
      await setLocaleAction(next, pathname);
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={t("language")}
      aria-busy={pending || undefined}
      className={`lang-switch ${tone === "inverse" ? "lang-switch--inverse" : ""} ${className ?? ""}`}
      data-testid="locale-switcher"
    >
      {OPTIONS.map((o) => {
        const active = o.locale === locale;
        return (
          <button
            key={o.locale}
            type="button"
            lang={o.locale}
            onClick={() => switchTo(o.locale)}
            disabled={pending}
            aria-pressed={active}
            aria-label={o.name}
            className="lang-switch__opt"
            data-testid={`locale-${o.locale}`}
          >
            {o.short}
          </button>
        );
      })}
    </div>
  );
}

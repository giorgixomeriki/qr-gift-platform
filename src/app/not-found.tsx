import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Compass } from "lucide-react";
import { StatusScreen } from "@/components/flow/status-screen";
import { LocaleSwitcher } from "@/components/greeting/locale-switcher";
import { localizedPath } from "@/lib/i18n/routing";
import { isLocale } from "@/lib/i18n/config";

/**
 * Any missing page. A missing QR card has its own screen
 * (app/g/[token]/not-found.tsx) that asks the visitor to scan again.
 */
export default async function NotFound() {
  const t = await getTranslations("qr");
  const locale = await getLocale();
  const home = localizedPath("/", isLocale(locale) ? locale : "ka");
  return (
    <StatusScreen
      icon={<Compass aria-hidden />}
      title={t("pageNotFoundTitle")}
      body={t("pageNotFoundBody")}
      action={
        <Link href={home} className="sig-cta" data-testid="not-found-home">
          {t("pageNotFoundAction")}
        </Link>
      }
      headerEnd={<LocaleSwitcher />}
    />
  );
}

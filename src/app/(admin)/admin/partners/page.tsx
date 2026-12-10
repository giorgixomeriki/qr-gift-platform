import Link from "next/link";
import { Store } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin, requireAdminPage } from "@/lib/auth/admin";
import { listDeletedPartners, listPartners } from "@/lib/partners/service";
import { CreatePartnerForm } from "@/components/admin/create-partner-form";
import { env } from "@/lib/env";
import { DefaultPriceForm } from "@/components/admin/default-price-form";
import { getDefaultPricing, listPartnerPriceOverrides } from "@/lib/payments/pricing-admin";
import { formatMinorAmount } from "@/lib/format/money";
import { formatBpsAsPercent } from "@/lib/payments/split";
import { NotAdmin } from "@/components/admin/not-admin";
import { Badge, EmptyState, PageHeader, Panel, table } from "@/components/dashboard/ui";

export default async function AdminPartnersPage() {
  const { user, isAdmin } = await requireAdminPage();

  const t = await getTranslations("admin");
  // Same graceful-degradation guard as the dashboard: a signed-in non-admin
  // sees a plain message instead of requireAdmin's UnauthorizedError crashing
  // into an unhandled server exception / generic error page.
  if (!isAdmin) return <NotAdmin message={t("notAdmin", { email: user.email ?? "" })} />;

  const { partners, deletedPartners, defaultPricing, overrides } = await requireAdmin(async (tx) => ({
    partners: await listPartners(tx),
    deletedPartners: await listDeletedPartners(tx),
    defaultPricing: await getDefaultPricing(tx),
    overrides: await listPartnerPriceOverrides(tx),
  }));
  const tp = await getTranslations("admin.partnersPage");
  const tPricing = await getTranslations("admin.pricing");
  const locale = await getLocale();
  const tStatus = await getTranslations("enums.partnerStatus");
  const tInventory = await getTranslations("handover.inventory");

  return (
    <div className="flex flex-col gap-8" data-testid="admin-partners-page">
      <PageHeader title={tp("title")} description={tp("total", { count: partners.length })} />

      <Panel title={tPricing("defaultPriceTitle")}>
        <DefaultPriceForm amountMinor={defaultPricing.amountMinor} currency={defaultPricing.currency} />
      </Panel>

      <Panel title={tp("createTitle")}>
        <CreatePartnerForm phoneEnabled={env.PARTNER_PHONE_AUTH_ENABLED} />
      </Panel>

      <Panel flush>
        {partners.length === 0 ? (
          <EmptyState icon={<Store aria-hidden />} title={tp("empty")} />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead className={table.thead}>
                <tr>
                  <th className={table.th}>{tp("tableName")}</th>
                  <th className={table.th}>{tp("tableSlug")}</th>
                  <th className={`${table.th} text-right`}>{tp("tablePrice")}</th>
                  <th className={`${table.th} text-right`}>{tp("tableCommission")}</th>
                  <th className={table.th}>{tp("tableStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => (
                  <tr key={p.id} className={table.tr} data-testid="partner-row">
                    <td className={table.td}>
                      <Link href={`/admin/partners/${p.id}`} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                        {p.name}
                      </Link>
                    </td>
                    <td className={`${table.td} font-mono text-caption text-ink-3`}>{p.slug}</td>
                    <td className={`${table.td} text-right tabular-nums`}>
                      {overrides.has(p.id) ? (
                        formatMinorAmount(overrides.get(p.id)!, p.currency, locale, { fixed: true })
                      ) : (
                        <span className="text-ink-3">{tPricing("defaultShort")}</span>
                      )}
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{formatBpsAsPercent(p.commissionRateBps)}%</td>
                    <td className={table.td}>
                      <span className="inline-flex flex-wrap gap-1.5">
                        <Badge tone={p.status === "ACTIVE" ? "success" : "danger"}>{tStatus(p.status)}</Badge>
                        {p.isCentralStock && <Badge tone="info">{tInventory("central.title")}</Badge>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {deletedPartners.length > 0 && (
        <Panel title={tp("deletedTitle")} description={tp("deletedHint")} flush>
          <ul className="divide-y divide-line" data-testid="deleted-partners">
            {deletedPartners.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3" data-testid="deleted-partner-row">
                <Link href={`/admin/partners/${p.id}`} className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
                  {p.name}
                </Link>
                <span className="text-caption text-ink-3 tabular-nums">{p.deletedAt!.toLocaleDateString(locale === "ka" ? "ka-GE" : "en-GB")}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

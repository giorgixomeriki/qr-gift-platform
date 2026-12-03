import { getTranslations } from "next-intl/server";
import { requireAdmin, requireAdminPage } from "@/lib/auth/admin";
import { listOpenReports, listStaleDrafts } from "@/lib/moderation/service";
import { DRAFT_RELEASE_MIN_IDLE_HOURS } from "@/lib/greetings/release";
import { NotAdmin } from "@/components/admin/not-admin";
import { ModerationSearch, OpenReportsList, StaleDraftsList } from "@/components/admin/moderation-panel";
import { PageHeader, Panel } from "@/components/dashboard/ui";

/**
 * Admin moderation (Phase 4 §12/§13) — operational metadata only, never
 * Greeting content. Every Block/Unblock is reason-required and audit logged
 * (see lib/moderation/service.ts). Abandoned drafts can be released back to
 * inventory one by one by an admin (lib/greetings/release.ts); nothing is
 * recycled automatically.
 */
export default async function AdminModerationPage() {
  const { user, isAdmin } = await requireAdminPage();

  const t = await getTranslations("admin");
  if (!isAdmin) return <NotAdmin message={t("notAdmin", { email: user.email ?? "" })} />;

  const { reports, staleDrafts } = await requireAdmin(async (tx) => ({
    reports: await listOpenReports(tx),
    staleDrafts: await listStaleDrafts(tx, DRAFT_RELEASE_MIN_IDLE_HOURS),
  }));
  const tm = await getTranslations("admin.moderation");

  return (
    <div className="flex flex-col gap-8" data-testid="admin-moderation-page">
      <PageHeader title={tm("title")} description={tm("subtitle")} />

      <Panel title={tm("findTitle")} description={tm("contentHiddenNote")}>
        <ModerationSearch />
      </Panel>

      <Panel title={tm("openReportsTitle", { count: reports.length })} flush>
        <OpenReportsList reports={reports} />
      </Panel>

      <Panel title={tm("staleDraftsTitle", { count: staleDrafts.length, hours: DRAFT_RELEASE_MIN_IDLE_HOURS })} description={tm("staleDraftsNote")} flush>
        <StaleDraftsList drafts={staleDrafts} idleHours={DRAFT_RELEASE_MIN_IDLE_HOURS} />
      </Panel>
    </div>
  );
}

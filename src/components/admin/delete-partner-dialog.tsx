"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { adminDeletePartnerAction, adminPreviewPartnerDeletionAction } from "@/lib/partners/actions";
import type { PartnerDeletionPreview } from "@/lib/partners/deletion";

const ERROR_KEYS = [
  "payment_pending",
  "counts_changed",
  "partner_already_deleted",
  "partner_protected",
  "partner_not_found",
  "partner_delete_forbidden",
  "mfa_required",
  "unauthorized",
] as const;

/**
 * Admin partner deletion (migrations/0041). Opens a modal that loads the
 * database's own plan: how many QR codes are deleted and how many paid
 * greetings are preserved. The admin types the partner's name; the numbers
 * shown are sent back, so a change in between deletes nothing.
 */
export function DeletePartnerDialog({ partnerId, partnerName, deleted = false }: { partnerId: string; partnerName: string; deleted?: boolean }) {
  const t = useTranslations("admin.partnerDetail");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<PartnerDeletionPreview | null>(null);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const errorText = (code?: string) =>
    t(`deleteDialog.errors.${(ERROR_KEYS as readonly string[]).includes(code ?? "") ? code : "generic"}`);

  async function load() {
    setPreview(null);
    setError(null);
    const res = await adminPreviewPartnerDeletionAction(partnerId);
    if (res.ok) setPreview(res.preview);
    else setError(errorText(res.code));
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function openDialog() {
    setTyped("");
    setDone(null);
    setOpen(true);
    void load();
  }

  async function confirm() {
    if (!preview) return;
    setPending(true);
    setError(null);
    const res = await adminDeletePartnerAction(partnerId, { qrToDelete: preview.qrToDelete, paidPreserved: preview.paidPreserved });
    setPending(false);
    if (!res.ok) {
      setError(errorText(res.code));
      if (res.code === "counts_changed" || res.code === "payment_pending") void load();
      return;
    }
    // The page re-renders as "deleted" (without this dialog) only once the
    // admin closes it, so the summary stays readable.
    setDone(t("deleteDialog.done", { qr: res.result.qrDeleted, paid: res.result.paidPreserved }));
  }

  function handleClosed() {
    setOpen(false);
    if (done) {
      setDone(null);
      router.refresh();
    }
  }

  const blocked = !preview || preview.paymentPending > 0 || preview.deleted || preview.protected;
  const nameMatches = typed.trim() === partnerName.trim();
  const rows: { key: keyof PartnerDeletionPreview; label: string; strong?: boolean }[] = [
    { key: "qrToDelete", label: t("deleteDialog.qrToDelete"), strong: true },
    { key: "paidPreserved", label: t("deleteDialog.paidPreserved"), strong: true },
    { key: "otherPreserved", label: t("deleteDialog.otherPreserved") },
    { key: "draftsToRemove", label: t("deleteDialog.draftsToRemove") },
    { key: "mediaFiles", label: t("deleteDialog.mediaFiles") },
    { key: "ordersToCancel", label: t("deleteDialog.ordersToCancel") },
    { key: "logins", label: t("deleteDialog.logins") },
    { key: "pendingInvitations", label: t("deleteDialog.pendingInvitations") },
    { key: "publicLocations", label: t("deleteDialog.publicLocations") },
  ];

  return (
    <>
      {!deleted && (
        <Button size="sm" variant="danger" onClick={openDialog} data-testid="partner-delete-open">
          {t("deletePartner")}
        </Button>
      )}
      <dialog
        ref={dialogRef}
        onClose={handleClosed}
        aria-labelledby="partner-delete-title"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-black/50"
        data-testid="partner-delete-dialog"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id="partner-delete-title" className="text-h3">
            {t("deleteDialog.title", { name: partnerName })}
          </h2>

          {done ? (
            <p className="text-body" role="status" data-testid="partner-delete-done">
              {done}
            </p>
          ) : !preview && !error ? (
            <p className="text-caption text-ink-2">{t("deleteDialog.loading")}</p>
          ) : preview ? (
            <>
              <p className="text-label text-danger">{t("deleteDialog.intro")}</p>
              <dl className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {rows.map((row) => (
                  <div key={row.key} className="flex items-baseline justify-between gap-4 px-3 py-2">
                    <dt className={row.strong ? "text-label" : "text-caption text-ink-2"}>{row.label}</dt>
                    <dd className={`font-mono tabular-nums ${row.strong ? "text-label" : "text-caption"}`} data-testid={`partner-delete-${row.key}`}>
                      {String(preview[row.key])}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="text-caption text-ink-2">{t("deleteDialog.keeps")}</p>
              {preview.paymentPending > 0 && (
                <p className="text-caption text-danger" role="alert" data-testid="partner-delete-payment-pending">
                  {t("deleteDialog.paymentPending", { count: preview.paymentPending })}
                </p>
              )}
              {!blocked && (
                <label className="flex flex-col gap-1 text-caption">
                  {t("deleteDialog.typeName")}
                  <input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    autoComplete="off"
                    className="rounded-md border border-line bg-surface px-3 py-2 text-body"
                    data-testid="partner-delete-name"
                  />
                </label>
              )}
            </>
          ) : null}

          {error && (
            <p className="text-caption text-danger" role="alert" data-testid="partner-delete-error">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {done ? tCommon("close") : tCommon("cancel")}
            </Button>
            {!done && (
              <Button
                size="sm"
                className="bg-danger hover:bg-danger"
                onClick={confirm}
                loading={pending}
                disabled={blocked || !nameMatches}
                data-testid="partner-delete-confirm"
              >
                {t("deleteDialog.confirm")}
              </Button>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

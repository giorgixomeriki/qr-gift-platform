"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { InventoryQrRow } from "@/lib/qr/credential-access";

type Scope = "selected" | "batch";
type Format = "pdf" | "zip";
type Page = "a4" | "exact";

/**
 * Admin print-ready export (lib/qr/print-export.ts): choose whole batch or the
 * current selection, PDF (A4 or exact 28 mm page) or a ZIP of PNGs, see the
 * exact count, then generate. Downloads via fetch so the admin sees progress
 * and errors; the file name comes from the server.
 */
export function PrintExportPanel({ batchId, rows, selectedIds }: { batchId: string; rows: InventoryQrRow[]; selectedIds: string[] }) {
  const t = useTranslations("inventoryTable.printExport");
  const [open, setOpen] = useState(false);
  const [scopeChoice, setScope] = useState<Scope>("batch");
  const [format, setFormat] = useState<Format>("pdf");
  const [page, setPage] = useState<Page>("a4");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const scope: Scope = scopeChoice === "selected" && selectedIds.length > 0 ? "selected" : "batch";
  const selectedSet = new Set(selectedIds);
  const target = scope === "selected" ? rows.filter((r) => selectedSet.has(r.id)) : rows;
  const notAvailable = target.filter((r) => r.status !== "AVAILABLE").length;

  async function generate() {
    setPending(true);
    setMessage(null);
    try {
      const body = new FormData();
      body.set("format", format);
      body.set("page", page);
      body.set("scope", scope);
      if (scope === "selected") for (const id of selectedIds) body.append("id", id);
      const response = await fetch(`/api/qr/batches/${batchId}/print-export`, { method: "POST", body });
      if (!response.ok) {
        setMessage({ tone: "error", text: t("failed", { status: response.status }) });
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileNameFrom(response.headers.get("content-disposition")) ?? `qr-export.${format}`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage({ tone: "ok", text: t("done", { count: Number(response.headers.get("x-qr-export-count") ?? target.length) }) });
    } catch {
      setMessage({ tone: "error", text: t("failed", { status: 0 }) });
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} disabled={rows.length === 0} icon={<FileDown className="size-4" aria-hidden />} data-testid="print-export-open">
        {t("open")}
      </Button>
    );
  }

  const radio = "size-4 accent-[var(--ink)]";
  return (
    <div className="flex w-full flex-col gap-3 rounded-[var(--radius-md)] bg-paper p-4 ring-1 ring-line" data-testid="print-export-panel">
      <p className="text-label text-ink">{t("title")}</p>

      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-caption text-ink-2">
        <legend className="sr-only">{t("scopeLegend")}</legend>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name={`scope-${batchId}`} className={radio} checked={scope === "batch"} onChange={() => setScope("batch")} data-testid="print-export-scope-batch" />
          {t("scopeBatch", { count: rows.length })}
        </label>
        <label className="inline-flex items-center gap-2">
          <input
            type="radio"
            name={`scope-${batchId}`}
            className={radio}
            checked={scope === "selected"}
            disabled={selectedIds.length === 0}
            onChange={() => setScope("selected")}
            data-testid="print-export-scope-selected"
          />
          {t("scopeSelected", { count: selectedIds.length })}
        </label>
      </fieldset>

      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-caption text-ink-2">
        <legend className="sr-only">{t("formatLegend")}</legend>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name={`format-${batchId}`} className={radio} checked={format === "pdf" && page === "a4"} onChange={() => { setFormat("pdf"); setPage("a4"); }} data-testid="print-export-pdf-a4" />
          {t("pdfA4")}
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name={`format-${batchId}`} className={radio} checked={format === "pdf" && page === "exact"} onChange={() => { setFormat("pdf"); setPage("exact"); }} data-testid="print-export-pdf-exact" />
          {t("pdfExact")}
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name={`format-${batchId}`} className={radio} checked={format === "zip"} onChange={() => setFormat("zip")} data-testid="print-export-zip" />
          {t("zipPng")}
        </label>
      </fieldset>

      <p className="text-caption text-ink" data-testid="print-export-count">
        {t("summary", { count: target.length })}
      </p>
      {notAvailable > 0 && (
        <p className="text-caption text-warning" data-testid="print-export-warning">
          {t("notAvailableWarning", { count: notAvailable })}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={generate} disabled={pending || target.length === 0} data-testid="print-export-generate">
          {pending ? t("generating") : t("generate", { count: target.length })}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          {t("close")}
        </Button>
        {message && (
          <span className={`text-caption ${message.tone === "error" ? "text-danger" : "text-ink-2"}`} role={message.tone === "error" ? "alert" : "status"} data-testid="print-export-message">
            {message.text}
          </span>
        )}
      </div>
    </div>
  );
}

function fileNameFrom(disposition: string | null): string | null {
  if (!disposition) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      // fall through to the ASCII name
    }
  }
  return /filename="([^"]+)"/i.exec(disposition)?.[1] ?? null;
}

import { NextRequest } from "next/server";
import { z } from "zod";
import { resolveOperatorViewer } from "@/lib/auth/admin";
import { withUserContext } from "@/db/client";
import { getQrBatch, listQrCodesForBatch, markExported } from "@/lib/qr/batches";
import { buildQrPngZip, buildQrPrintPdf, contentDisposition, exportFileNames, QR_PRINT_SIZE_MM } from "@/lib/qr/print-export";
import { recordAuditLog } from "@/lib/audit";

/**
 * Print-ready QR export (Admin only): one exact 28 × 28 mm QR per PDF page
 * (A4 centred, or a 28 mm page), or a ZIP of ≥600 dpi PNGs with a manifest.
 * See lib/qr/print-export.ts for the geometry.
 *
 * A form POST (the browser downloads the attachment), not GET: a selection
 * can hold up to 2000 ids. Partners keep the existing CSV and print sheet;
 * this full-credential export is for admins (who can release any card,
 * lib/qr/credential-access.ts). Order is the batch's own (creation time,
 * then id as a stable tie-break); a selection keeps that order. Audit logged.
 */
export const dynamic = "force-dynamic";

const MAX_CODES = 2000;

const formSchema = z.object({
  format: z.enum(["pdf", "zip"]),
  page: z.enum(["a4", "exact"]).default("a4"),
  scope: z.enum(["batch", "selected"]),
  ids: z.array(z.uuid()).max(MAX_CODES),
});

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest, { params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params;
  if (!z.uuid().safeParse(batchId).success) return new Response("Not found", { status: 404, headers: NO_STORE });

  // Cross-site form posts never carry the session (SameSite cookies); refuse them outright anyway.
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response("Forbidden", { status: 403, headers: NO_STORE });

  const operator = await resolveOperatorViewer();
  if (operator.kind === "ANONYMOUS") return new Response("Unauthorized", { status: 401, headers: NO_STORE });
  if (operator.kind === "MFA_REQUIRED") return new Response("Multi-factor authentication required", { status: 403, headers: NO_STORE });
  if (operator.kind !== "ADMIN") return new Response("Forbidden", { status: 403, headers: NO_STORE });
  const { user } = operator;

  const form = await request.formData().catch(() => null);
  const parsed = formSchema.safeParse({
    format: form?.get("format"),
    page: form?.get("page") ?? undefined,
    scope: form?.get("scope"),
    ids: form?.getAll("id") ?? [],
  });
  if (!parsed.success) return new Response("Bad request", { status: 400, headers: NO_STORE });
  const input = parsed.data;
  if (input.scope === "selected" && input.ids.length === 0) return new Response("Nothing selected", { status: 400, headers: NO_STORE });

  const data = await withUserContext(user.id, async (tx) => {
    const batch = await getQrBatch(tx, batchId);
    if (!batch) return null;
    const all = (await listQrCodesForBatch(tx, batchId)).toSorted(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    let codes = all;
    if (input.scope === "selected") {
      const wanted = new Set(input.ids);
      codes = all.filter((qr) => wanted.has(qr.id));
      // Every selected id must belong to THIS batch: no silent partial export.
      if (codes.length !== wanted.size) return { batch, codes: null };
    }
    if (codes.length === 0 || codes.length > MAX_CODES) return { batch, codes: null };

    await markExported(tx, batchId);
    await recordAuditLog(tx, {
      actorType: "ADMIN",
      actorId: user.id,
      action: "QR_PRINT_EXPORTED",
      targetType: "qr_batch",
      targetId: batch.id,
      metadata: {
        partnerId: batch.partnerId,
        format: input.format,
        page: input.format === "pdf" ? input.page : null,
        scope: input.scope,
        codes: codes.length,
        notAvailable: codes.filter((qr) => qr.status !== "AVAILABLE").length,
        sizeMm: QR_PRINT_SIZE_MM,
      },
    });
    return { batch, codes };
  });

  if (!data) return new Response("Not found", { status: 404, headers: NO_STORE });
  if (!data.codes) return new Response("Bad request", { status: 400, headers: NO_STORE });

  const items = data.codes.map((qr) => ({ publicToken: qr.publicToken }));
  const names = exportFileNames({
    batchLabel: data.batch.label,
    batchId: data.batch.id,
    count: items.length,
    page: input.format === "pdf" ? input.page : "a4",
    ext: input.format,
    now: new Date(),
  });

  const body =
    input.format === "pdf"
      ? await buildQrPrintPdf(items, { page: input.page, title: `${data.batch.label} — ${items.length} QR (28 mm)` })
      : await buildQrPngZip(items);

  return new Response(new Uint8Array(body), {
    headers: {
      ...NO_STORE,
      "Content-Type": input.format === "pdf" ? "application/pdf" : "application/zip",
      "Content-Disposition": contentDisposition(names),
      "X-QR-Export-Count": String(items.length),
    },
  });
}

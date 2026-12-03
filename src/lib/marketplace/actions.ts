"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { startGreeting } from "@/lib/greetings/start";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { editTokenCookieName, EDIT_TOKEN_COOKIE_OPTIONS } from "@/lib/security/edit-token";
import { logServerError } from "@/lib/log";
import { marketplaceOrdersEnabled } from "./flag";
import {
  activateOrder,
  cancelOrder,
  CLOSING_REASONS,
  createOrderQr,
  markFulfilled,
  markPreviewSent,
  MarketplaceError,
  recordOrder,
  recordOrderSchema,
  recordRefund,
  reopenForChanges,
  verifyOrder,
  type ClosingReason,
} from "./service";

/**
 * Admin → Marketplace orders. Every action: feature flag, admin with a real
 * second factor (financial: the MFA pause does not apply), then the service
 * (which the database re-checks). Results come back as ?notice= / ?error= on
 * the page — no client state, no optimistic updates.
 */
const BASE = "/admin/marketplace";

function guard() {
  if (!marketplaceOrdersEnabled()) redirect("/admin/dashboard");
}

function fail(path: string, err: unknown, scope: string): never {
  if (err instanceof MarketplaceError) redirect(`${path}?error=${err.code}`);
  // redirect() throws; let Next handle it.
  if (err && typeof err === "object" && "digest" in err) throw err;
  logServerError(scope, err);
  redirect(`${path}?error=failed`);
}

function reasonOf(formData: FormData): ClosingReason {
  const r = String(formData.get("reason") ?? "");
  if (!(CLOSING_REASONS as readonly string[]).includes(r)) throw new MarketplaceError("invalid", "reason");
  return r as ClosingReason;
}

export async function recordMarketplaceOrderAction(formData: FormData): Promise<never> {
  guard();
  const parsed = recordOrderSchema.safeParse({
    marketplace: formData.get("marketplace"),
    externalOrderId: formData.get("externalOrderId"),
    externalTransactionId: formData.get("externalTransactionId") ?? "",
    listingRef: formData.get("listingRef"),
    productKind: formData.get("productKind"),
    currency: formData.get("currency"),
    amount: formData.get("amount"),
  });
  if (!parsed.success) redirect(`${BASE}?error=invalid`);
  let id: string;
  try {
    id = await requireAdmin((tx, adminUserId) => recordOrder(tx, adminUserId, parsed.data), { financial: true });
  } catch (err) {
    fail(BASE, err, "recordMarketplaceOrderAction");
  }
  revalidatePath(BASE);
  redirect(`${BASE}/${id}?notice=recorded`);
}

async function step(id: string, scope: string, notice: string, fn: Parameters<typeof requireAdmin>[0]): Promise<never> {
  guard();
  const path = `${BASE}/${encodeURIComponent(id)}`;
  try {
    await requireAdmin(fn, { financial: true });
  } catch (err) {
    fail(path, err, scope);
  }
  revalidatePath(BASE);
  redirect(`${path}?notice=${notice}`);
}

export async function verifyMarketplaceOrderAction(id: string, formData: FormData): Promise<never> {
  const attest = {
    paid: formData.get("attestPaid") === "on",
    amountMatches: formData.get("attestAmount") === "on",
  };
  return step(id, "verifyMarketplaceOrderAction", "verified", (tx, admin) => verifyOrder(tx, admin, id, attest));
}

/**
 * Mints the order's QR (once), claims it through the ordinary start flow and
 * gives THIS browser the edit cookie, then opens the normal editor at
 * /g/{token}. The greeting is prepared exactly like any other; it has no
 * checkout (the database refuses a bank order for a MARKETPLACE QR).
 */
export async function openMarketplaceEditorAction(id: string): Promise<never> {
  guard();
  const path = `${BASE}/${encodeURIComponent(id)}`;
  let token: string;
  try {
    const qr = await requireAdmin((tx) => createOrderQr(tx, id), {
      financial: true,
    });
    token = qr.publicToken;
    const state = await resolveQrState(token);
    if (state.kind === "available") {
      const started = await startGreeting(token);
      const store = await cookies();
      store.set(editTokenCookieName(started.greetingId), started.editToken, EDIT_TOKEN_COOKIE_OPTIONS);
    } else if (state.kind !== "draft") {
      redirect(`${path}?error=not_ready`);
    }
  } catch (err) {
    fail(path, err, "openMarketplaceEditorAction");
  }
  revalidatePath(BASE);
  redirect(`/g/${token}`);
}

export async function previewSentAction(id: string): Promise<never> {
  return step(id, "previewSentAction", "preview", (tx, admin) => markPreviewSent(tx, admin, id));
}

export async function reopenForChangesAction(id: string): Promise<never> {
  return step(id, "reopenForChangesAction", "reopened", (tx, admin) => reopenForChanges(tx, admin, id));
}

export async function activateMarketplaceOrderAction(id: string, formData: FormData): Promise<never> {
  if (formData.get("confirmActivate") !== "on") {
    guard();
    redirect(`${BASE}/${encodeURIComponent(id)}?error=attestation_required`);
  }
  return step(id, "activateMarketplaceOrderAction", "activated", async (tx) => {
    await activateOrder(tx, id);
  });
}

export async function fulfilledAction(id: string): Promise<never> {
  return step(id, "fulfilledAction", "fulfilled", (tx, admin) => markFulfilled(tx, admin, id));
}

export async function cancelMarketplaceOrderAction(id: string, formData: FormData): Promise<never> {
  return step(id, "cancelMarketplaceOrderAction", "canceled", (tx, admin) => cancelOrder(tx, admin, id, reasonOf(formData)));
}

export async function recordMarketplaceRefundAction(id: string, formData: FormData): Promise<never> {
  return step(id, "recordMarketplaceRefundAction", "refunded", async (tx, admin) => {
    await recordRefund(tx, admin, id, {
      amount: String(formData.get("amount") ?? "").trim(),
      reason: reasonOf(formData),
    });
  });
}

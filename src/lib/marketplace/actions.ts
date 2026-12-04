"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { startGreeting } from "@/lib/greetings/start";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { editTokenCookieName, EDIT_TOKEN_COOKIE_OPTIONS } from "@/lib/security/edit-token";
import { logServerError } from "@/lib/log";
import { marketplaceChannelEnabled, marketplaceOrdersEnabled } from "./flag";
import { CHECKED_IN, isMarketplace, MANUAL_PAYMENT_METHODS, type CheckedIn, type ManualPaymentMethod } from "./platforms";
import {
  activateOrder,
  cancelOrder,
  CLOSING_REASONS,
  createOrderQr,
  getOrder,
  markFulfilled,
  markPreviewSent,
  MarketplaceError,
  recordOrder,
  recordFee,
  recordOrderSchema,
  recordRefund,
  reopenForChanges,
  verifyOrder,
  type ClosingReason,
} from "./service";

/**
 * Admin → Marketplace orders. Every action: module feature flag, admin with a
 * real second factor (financial: the MFA pause does not apply), then the
 * service (which the database re-checks). Recording, verifying, opening the
 * editor and activating also need the order's own channel flag (flag.ts);
 * delivery, fees, cancel and refund do not, so a channel can be switched off
 * without stranding orders already paid. Results come back as ?notice= /
 * ?error= on the page — no client state, no optimistic updates.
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

/** Throws channel_disabled unless the order's marketplace is switched on. */
async function requireChannel(tx: Parameters<Parameters<typeof requireAdmin>[0]>[0], id: string) {
  const order = await getOrder(tx, id);
  if (!marketplaceChannelEnabled(order.marketplace)) throw new MarketplaceError("channel_disabled");
}

export async function recordMarketplaceOrderAction(formData: FormData): Promise<never> {
  guard();
  const marketplace = formData.get("marketplace");
  if (!isMarketplace(marketplace) || !marketplaceChannelEnabled(marketplace)) redirect(`${BASE}?error=channel_disabled`);
  const parsed = recordOrderSchema.safeParse({
    marketplace,
    externalOrderId: String(formData.get("externalOrderId") ?? ""),
    externalTransactionId: String(formData.get("externalTransactionId") ?? ""),
    listingRef: formData.get("listingRef"),
    productKind: formData.get("productKind"),
    currency: formData.get("currency"),
    amount: formData.get("amount"),
    fee: String(formData.get("fee") ?? ""),
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    redirect(`${BASE}?error=${field === "externalOrderId" || field === "externalTransactionId" ? "id_format" : field === "fee" ? "fee" : "invalid"}`);
  }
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
  const checkedIn = String(formData.get("checkedIn") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "");
  const attest = {
    paid: formData.get("attestPaid") === "on",
    amountMatches: formData.get("attestAmount") === "on",
    checkedIn: (CHECKED_IN as readonly string[]).includes(checkedIn) ? (checkedIn as CheckedIn) : undefined,
    paymentMethod: (MANUAL_PAYMENT_METHODS as readonly string[]).includes(paymentMethod) ? (paymentMethod as ManualPaymentMethod) : undefined,
  };
  return step(id, "verifyMarketplaceOrderAction", "verified", async (tx, admin) => {
    await requireChannel(tx, id);
    await verifyOrder(tx, admin, id, attest);
  });
}

export async function recordMarketplaceFeeAction(id: string, formData: FormData): Promise<never> {
  return step(id, "recordMarketplaceFeeAction", "fee", (tx, admin) => recordFee(tx, admin, id, String(formData.get("fee") ?? "").trim()));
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
    const qr = await requireAdmin(
      async (tx) => {
        await requireChannel(tx, id);
        return createOrderQr(tx, id);
      },
      { financial: true },
    );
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
    await requireChannel(tx, id);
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

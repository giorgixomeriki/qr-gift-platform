"use server";

import { revalidatePath } from "next/cache";
import { MfaRequiredError, UnauthorizedError, requireAdmin } from "@/lib/auth/admin";
import { requirePartnerContext } from "@/lib/auth/partner-context";
import {
  createPartnerSchema,
  updatePartnerSchema,
  partnerStatusSchema,
  addPartnerMemberSchema,
  addPartnerMemberByEmailSchema,
  updatePartnerMemberRoleSchema,
} from "@/lib/validation/partners";
import * as partnerService from "./service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { logServerError } from "@/lib/log";
import { env } from "@/lib/env";
import { LoginAccessError } from "./login-access";
import { z } from "zod";
import { deletePartner, previewPartnerDeletion, PartnerDeletionError, type PartnerDeletionPreview, type PartnerDeletionResult } from "./deletion";

export type ActionResult = { ok: true } | { ok: false; error: string; code?: string };
export type AddMemberByEmailResult = { ok: true; invited: boolean } | { ok: false; error: string };

function errorResult(scope: string, err: unknown, context: Record<string, string | number | undefined> = {}): ActionResult {
  if (err instanceof LoginAccessError) return { ok: false, error: err.code, code: err.code };
  logServerError(scope, err, context);
  return { ok: false, error: err instanceof Error ? err.message : "Something went wrong" };
}

function errorResultEmail(scope: string, err: unknown, context: Record<string, string | number | undefined> = {}): AddMemberByEmailResult {
  logServerError(scope, err, context);
  return { ok: false, error: err instanceof Error ? err.message : "Something went wrong" };
}

const MANAGE_ROLES = ["OWNER", "ADMIN"] as const;

function requireManageRole(role: string) {
  if (!(MANAGE_ROLES as readonly string[]).includes(role)) {
    throw new Error("Only an OWNER or ADMIN of this partner may perform this action");
  }
}

/**
 * One partner = one login while PARTNER_TEAM_MEMBERS_ENABLED is off: partner
 * owners cannot add staff logins at all, and an admin can add a login only
 * to a partner that has none (the activation flow in login-actions.ts is the
 * normal path). Existing extra members are untouched and keep working.
 */
async function assertSingleLoginAllowed(tx: Parameters<Parameters<typeof requireAdmin>[0]>[0], partnerId: string) {
  if (env.PARTNER_TEAM_MEMBERS_ENABLED) return;
  const members = await partnerService.listPartnerMembers(tx, partnerId);
  if (members.length > 0) throw new LoginAccessError("partner_has_login");
}

function assertTeamMembersEnabled() {
  if (!env.PARTNER_TEAM_MEMBERS_ENABLED) throw new Error("Team member logins are not enabled");
}

// ---------------------------------------------------------------------------
// Admin-only: Partner CRUD + status
// ---------------------------------------------------------------------------

export async function adminCreatePartnerAction(input: unknown): Promise<ActionResult> {
  try {
    const parsed = createPartnerSchema.parse(input);
    await requireAdmin((tx, adminUserId) => partnerService.createPartner(tx, adminUserId, parsed, { requireEmail: !env.PARTNER_PHONE_AUTH_ENABLED }));
    revalidatePath("/admin/partners");
    return { ok: true };
  } catch (err) {
    return errorResult("adminCreatePartnerAction", err);
  }
}

export async function adminUpdatePartnerAction(partnerId: string, input: unknown): Promise<ActionResult> {
  try {
    const parsed = updatePartnerSchema.parse(input);
    await requireAdmin((tx, adminUserId) =>
      partnerService.updatePartner(tx, { actorType: "ADMIN", actorId: adminUserId }, partnerId, parsed),
    );
    revalidatePath(`/admin/partners/${partnerId}`);
    return { ok: true };
  } catch (err) {
    return errorResult("adminUpdatePartnerAction", err, { partnerId });
  }
}

export async function adminSetPartnerStatusAction(partnerId: string, status: unknown): Promise<ActionResult> {
  try {
    const parsed = partnerStatusSchema.parse(status);
    await requireAdmin((tx, adminUserId) => partnerService.setPartnerStatus(tx, adminUserId, partnerId, parsed));
    revalidatePath(`/admin/partners/${partnerId}`);
    revalidatePath("/admin/partners");
    return { ok: true };
  } catch (err) {
    return errorResult("adminSetPartnerStatusAction", err, { partnerId });
  }
}

// ---------------------------------------------------------------------------
// Admin-only: delete a partner (migrations/0041). Irreversible and it cancels
// orders, so it needs a real second factor like the money actions (no MFA
// pause). The confirmation sends back the numbers the admin saw.
// ---------------------------------------------------------------------------

export type PartnerDeletionPreviewResult = { ok: true; preview: PartnerDeletionPreview } | { ok: false; error: string; code?: string };
export type PartnerDeletionActionResult = { ok: true; result: PartnerDeletionResult } | { ok: false; error: string; code?: string };

const partnerIdSchema = z.string().uuid();
const deletionConfirmSchema = z.object({
  qrToDelete: z.number().int().min(0),
  paidPreserved: z.number().int().min(0),
});

function deletionError(scope: string, err: unknown, partnerId: string): { ok: false; error: string; code?: string } {
  if (err instanceof PartnerDeletionError) return { ok: false, error: err.code, code: err.code };
  if (err instanceof MfaRequiredError) return { ok: false, error: err.message, code: "mfa_required" };
  if (err instanceof UnauthorizedError) return { ok: false, error: err.message, code: "unauthorized" };
  logServerError(scope, err, { partnerId });
  return { ok: false, error: "Something went wrong" };
}

export async function adminPreviewPartnerDeletionAction(partnerId: string): Promise<PartnerDeletionPreviewResult> {
  try {
    const id = partnerIdSchema.parse(partnerId);
    const preview = await requireAdmin((tx) => previewPartnerDeletion(tx, id), { financial: true });
    return { ok: true, preview };
  } catch (err) {
    return deletionError("adminPreviewPartnerDeletionAction", err, partnerId);
  }
}

export async function adminDeletePartnerAction(partnerId: string, confirmed: unknown): Promise<PartnerDeletionActionResult> {
  try {
    const id = partnerIdSchema.parse(partnerId);
    const counts = deletionConfirmSchema.parse(confirmed);
    const result = await requireAdmin((tx) => deletePartner(tx, id, counts), { financial: true });
    revalidatePath("/admin/partners");
    revalidatePath(`/admin/partners/${id}`);
    revalidatePath("/admin/dashboard");
    return { ok: true, result };
  } catch (err) {
    return deletionError("adminDeletePartnerAction", err, partnerId);
  }
}

// ---------------------------------------------------------------------------
// Membership management — usable from either the admin console (any partner)
// or a partner's own dashboard (OWNER/ADMIN of THAT partner only, enforced
// both here and independently by RLS's partner_members_insert/update/delete).
//
// The by-email variants send a real invite email via Supabase Auth
// (resolveOrInviteUserByEmail) — AUTHENTICATION-ADJACENT abuse surface (a
// script could otherwise spam invite emails to arbitrary addresses under an
// authenticated admin/OWNER session). Rate-limited by the acting user's id.
// ---------------------------------------------------------------------------

export async function adminAddPartnerMemberAction(partnerId: string, input: unknown): Promise<ActionResult> {
  try {
    const parsed = addPartnerMemberSchema.parse(input);
    await requireAdmin(async (tx, adminUserId) => {
      await assertSingleLoginAllowed(tx, partnerId);
      return partnerService.addPartnerMember(tx, { actorType: "ADMIN", actorId: adminUserId }, partnerId, parsed);
    });
    revalidatePath(`/admin/partners/${partnerId}`);
    return { ok: true };
  } catch (err) {
    return errorResult("adminAddPartnerMemberAction", err, { partnerId });
  }
}

export async function adminAddPartnerMemberByEmailAction(partnerId: string, input: unknown): Promise<AddMemberByEmailResult> {
  try {
    const parsed = addPartnerMemberByEmailSchema.parse(input);
    const result = await requireAdmin(async (tx, adminUserId) => {
      await enforceRateLimit({ key: `member-invite:${adminUserId}`, limit: 20, windowSeconds: 60 });
      await assertSingleLoginAllowed(tx, partnerId);
      return partnerService.addPartnerMemberByEmail(tx, { actorType: "ADMIN", actorId: adminUserId }, partnerId, parsed);
    });
    revalidatePath(`/admin/partners/${partnerId}`);
    return { ok: true, invited: result.invited };
  } catch (err) {
    return errorResultEmail("adminAddPartnerMemberByEmailAction", err, { partnerId });
  }
}

export async function adminUpdatePartnerMemberRoleAction(
  partnerId: string,
  memberUserId: string,
  role: unknown,
): Promise<ActionResult> {
  try {
    const parsed = updatePartnerMemberRoleSchema.parse({ role });
    await requireAdmin((tx, adminUserId) =>
      partnerService.updatePartnerMemberRole(
        tx,
        { actorType: "ADMIN", actorId: adminUserId },
        partnerId,
        memberUserId,
        parsed.role,
      ),
    );
    revalidatePath(`/admin/partners/${partnerId}`);
    return { ok: true };
  } catch (err) {
    return errorResult("adminUpdatePartnerMemberRoleAction", err, { partnerId, memberUserId });
  }
}

export async function adminRemovePartnerMemberAction(partnerId: string, memberUserId: string): Promise<ActionResult> {
  try {
    await requireAdmin((tx, adminUserId) =>
      partnerService.removePartnerMember(tx, { actorType: "ADMIN", actorId: adminUserId }, partnerId, memberUserId),
    );
    revalidatePath(`/admin/partners/${partnerId}`);
    return { ok: true };
  } catch (err) {
    return errorResult("adminRemovePartnerMemberAction", err, { partnerId, memberUserId });
  }
}

export async function partnerAddMemberByEmailAction(input: unknown): Promise<AddMemberByEmailResult> {
  try {
    const parsed = addPartnerMemberByEmailSchema.parse(input);
    assertTeamMembersEnabled();
    const result = await requirePartnerContext(async (tx, ctx) => {
      requireManageRole(ctx.role);
      await enforceRateLimit({ key: `member-invite:${ctx.userId}`, limit: 20, windowSeconds: 60 });
      return partnerService.addPartnerMemberByEmail(tx, { actorType: "PARTNER", actorId: ctx.userId }, ctx.partnerId, parsed);
    });
    revalidatePath("/partner/dashboard");
    return { ok: true, invited: result.invited };
  } catch (err) {
    return errorResultEmail("partnerAddMemberByEmailAction", err);
  }
}

export async function partnerAddMemberAction(input: unknown): Promise<ActionResult> {
  try {
    const parsed = addPartnerMemberSchema.parse(input);
    assertTeamMembersEnabled();
    await requirePartnerContext(async (tx, ctx) => {
      requireManageRole(ctx.role);
      await partnerService.addPartnerMember(tx, { actorType: "PARTNER", actorId: ctx.userId }, ctx.partnerId, parsed);
    });
    revalidatePath("/partner/dashboard");
    return { ok: true };
  } catch (err) {
    return errorResult("partnerAddMemberAction", err);
  }
}

export async function partnerUpdateMemberRoleAction(memberUserId: string, role: unknown): Promise<ActionResult> {
  try {
    const parsed = updatePartnerMemberRoleSchema.parse({ role });
    await requirePartnerContext(async (tx, ctx) => {
      requireManageRole(ctx.role);
      await partnerService.updatePartnerMemberRole(
        tx,
        { actorType: "PARTNER", actorId: ctx.userId },
        ctx.partnerId,
        memberUserId,
        parsed.role,
      );
    });
    revalidatePath("/partner/dashboard");
    return { ok: true };
  } catch (err) {
    return errorResult("partnerUpdateMemberRoleAction", err, { memberUserId });
  }
}

export async function partnerRemoveMemberAction(memberUserId: string): Promise<ActionResult> {
  try {
    await requirePartnerContext(async (tx, ctx) => {
      requireManageRole(ctx.role);
      await partnerService.removePartnerMember(tx, { actorType: "PARTNER", actorId: ctx.userId }, ctx.partnerId, memberUserId);
    });
    revalidatePath("/partner/dashboard");
    return { ok: true };
  } catch (err) {
    return errorResult("partnerRemoveMemberAction", err, { memberUserId });
  }
}

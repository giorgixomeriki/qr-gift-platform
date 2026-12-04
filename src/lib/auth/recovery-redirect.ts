/**
 * Where /auth/confirm sends the browser after a recovery link.
 *
 * The origin is ALWAYS the configured public origin (NEXT_PUBLIC_APP_URL),
 * never the incoming request. Behind Render's proxy `request.url` is the
 * internal listener (https://localhost:10000), so building the redirect from
 * it sent production users to localhost. NEXT_PUBLIC_APP_URL is validated at
 * boot (lib/env-guards.ts): hosted deployments must use a bare https origin
 * that is not loopback; local development keeps its http://localhost default.
 *
 * Open-redirect safety: the path is fixed, `role` is reduced to an allowlist,
 * and nothing from the request contributes to the host.
 */
export type RecoveryRole = "admin" | "partner";

const ALLOWED_ROLES: ReadonlySet<string> = new Set(["admin", "partner"]);

export function recoveryRole(requested: string | null): RecoveryRole {
  return requested && ALLOWED_ROLES.has(requested) ? (requested as RecoveryRole) : "partner";
}

export function resetPasswordRedirect(appUrl: string, role: RecoveryRole, invalid = false): URL {
  const target = new URL("/reset-password", new URL(appUrl).origin);
  target.searchParams.set("role", role);
  if (invalid) target.searchParams.set("error", "invalid");
  return target;
}

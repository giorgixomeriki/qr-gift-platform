/**
 * Pure checks for the /auth/confirm redirect target (no DB, no network).
 * Regression: production recovery links landed on https://localhost:10000
 * because the redirect was built from request.url behind Render's proxy.
 */
import { recoveryRole, resetPasswordRedirect } from "../src/lib/auth/recovery-redirect";

let failed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  -> ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
}

const prod = "https://qrapp.ge";
check("1. admin success -> qrapp.ge", resetPasswordRedirect(prod, "admin").href === "https://qrapp.ge/reset-password?role=admin");
check("2. partner invalid -> qrapp.ge", resetPasswordRedirect(prod, "partner", true).href === "https://qrapp.ge/reset-password?role=partner&error=invalid");
check("3. local dev origin preserved", resetPasswordRedirect("http://localhost:3000", "admin").href === "http://localhost:3000/reset-password?role=admin");
check("4. path/query on base ignored (origin only)", resetPasswordRedirect("https://qrapp.ge/x?y=1", "admin").origin === prod);
check("5. role allowlist: admin", recoveryRole("admin") === "admin");
check("6. role allowlist: partner", recoveryRole("partner") === "partner");
for (const evil of ["https://evil.example", "//evil.example", "admin@evil.example", "/\\evil.example", "", null]) {
  const r = recoveryRole(evil);
  const url = resetPasswordRedirect(prod, r);
  check(`7. next=${JSON.stringify(evil)} -> partner on qrapp.ge`, r === "partner" && url.host === "qrapp.ge", url.href);
}

if (failed) { console.log(`\n${failed} FAILED`); process.exit(1); }
console.log("\nALL PASS");

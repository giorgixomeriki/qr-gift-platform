import { defineConfig, devices } from "@playwright/test";

/**
 * Admin partner deletion (migrations/0041) in a real browser: the confirmation
 * dialog's counts, the name check and the deleted state. Its own config (no
 * global admin setup) so it runs against any migrated + seeded database
 * (E2E_ENV_FILE picks another env file for the dev server):
 *   node --env-file=.env.local ./node_modules/.bin/playwright test -c playwright.partner-deletion.config.ts
 */
const port = process.env.E2E_PORT ?? "3994";
export default defineConfig({
  testDir: "./e2e",
  testMatch: /partner-deletion\.spec\.ts/,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-emulated", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `node --env-file=${process.env.E2E_ENV_FILE ?? ".env.local"} ./node_modules/.bin/next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { PAYMENTS_PROVIDER: "TEST", ALLOW_TEST_PAYMENTS: "true" },
  },
});

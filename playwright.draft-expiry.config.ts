import { defineConfig, devices } from "@playwright/test";

/**
 * Physical draft expiry (migrations/0038) in a real browser: the activity
 * pings, the "expired" notice, the fresh start for the next customer and a
 * second device's view. Its own config (no global admin setup) so it runs
 * against any migrated + seeded database:
 *   node --env-file=.env.local ./node_modules/.bin/playwright test -c playwright.draft-expiry.config.ts
 */
const port = process.env.E2E_PORT ?? "3993";
export default defineConfig({
  testDir: "./e2e",
  testMatch: /draft-expiry\.spec\.ts/,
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
    command: `node --env-file=.env.local ./node_modules/.bin/next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { PAYMENTS_PROVIDER: "TEST", ALLOW_TEST_PAYMENTS: "true" },
  },
});

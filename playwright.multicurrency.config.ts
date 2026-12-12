import { defineConfig, devices } from "@playwright/test";

/**
 * Multicurrency online gifts (migrations/0042) in a real browser: automatic
 * currency by time zone, manual switch (remembered, independent of language),
 * the online checkout in USD / EUR, and a physical card that stays GEL.
 * Its own config (no global admin setup), TEST payments only:
 *   E2E_ENV_FILE=.env.multicurrency node --env-file=.env.multicurrency ./node_modules/.bin/playwright test -c playwright.multicurrency.config.ts
 */
const port = process.env.E2E_PORT ?? "3994";
export default defineConfig({
  testDir: "./e2e",
  testMatch: /multicurrency\.spec\.ts/,
  workers: 1,
  timeout: 180_000,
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
    env: {
      PAYMENTS_PROVIDER: "TEST",
      ALLOW_TEST_PAYMENTS: "true",
      MULTICURRENCY_ENABLED: "1",
      ONLINE_GIFT_ENABLED: "1",
      INTERNATIONAL_LANDING_ENABLED: "1",
    },
  },
});

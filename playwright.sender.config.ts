import { defineConfig, devices } from "@playwright/test";

/**
 * Private sender access (migrations/0046) in a real browser, against a
 * server that is already running (see e2e/sender-access.spec.ts):
 *   node --env-file=<env> ./node_modules/.bin/playwright test -c playwright.sender.config.ts
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /sender-access\.spec\.ts/,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: process.env.E2E_OUTPUT_DIR ?? "test-results",
  use: { ...devices["Pixel 7"], baseURL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3990" },
});

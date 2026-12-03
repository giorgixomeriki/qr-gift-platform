import { defineConfig, devices } from "@playwright/test";

/**
 * Motion sound design e2e (e2e/motion-sound.spec.ts), isolated: lab pages
 * only (no database, no payments, no globalSetup), one worker. Boots
 * `next dev` with the lab and MOTION_SOUND_ENABLED on.
 *
 *   npx playwright test -c playwright.sound.config.ts
 *
 * Browser emulation, not real devices: it proves timing, gating and cleanup
 * (via the engine's opt-in play log), never how anything sounds.
 */
const port = process.env.E2E_PORT ?? "3995";
export default defineConfig({
  testDir: "./e2e",
  testMatch: /motion-sound\.spec\.ts/,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "android-chromium", use: { ...devices["Pixel 7"] } },
    { name: "iphone-webkit", use: { ...devices["iPhone 14"] } },
  ],
  webServer: {
    command: `node --env-file=.env.local ./node_modules/.bin/next dev -p ${port}`,
    url: `http://localhost:${port}/lab/sound`,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { NEXT_PUBLIC_LAB: "1", MOTION_SOUND_ENABLED: "1", NODE_OPTIONS: "--max-old-space-size=3072" },
  },
});

import { expect, test, type Page } from "@playwright/test";
import { COMPOSITION_CUES, FINALE_CUES, eventGain, THEME_DEFAULT_PRESET, type SoundEventId } from "../src/lib/sound/vocabulary";

/**
 * Motion sound design, in real browsers (lab pages; playwright.sound.config.ts).
 * The engine's opt-in log (window.__qrsSoundLog) records every sound that
 * actually started; AudioContext construction is counted. Emulation proves
 * timing, gating and cleanup — not how anything sounds (owner listening).
 */

const WORLDS: Record<string, { composition: keyof typeof COMPOSITION_CUES; finale: keyof typeof FINALE_CUES }> = {
  romantic: { composition: "quiet-light", finale: "evening-falls" },
  wedding: { composition: "vellum", finale: "vellum-close" },
  birthday: { composition: "paper-party", finale: "paper-encore" },
  celebration: { composition: "signal", finale: "afterglow" },
  elegant: { composition: "ink-and-stone", finale: "gallery-doors" },
  minimal: { composition: "just-words", finale: "full-stop" },
  "luxury-vintage": { composition: "keepsake", finale: "keepsake-seal" },
  "sakura-dream": { composition: "sakura", finale: "lantern-night" },
  "create-your-own": { composition: "studio", finale: "studio-close" },
};
const audible = (theme: string, events: readonly SoundEventId[]) => events.filter((e) => eventGain({ preset: THEME_DEFAULT_PRESET[theme]!, volume: 30, off: [] }, e) > 0);

async function instrument(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown> & { AudioContext?: typeof AudioContext };
    w.__qrsSoundLog = [];
    w.__acCount = 0;
    const A = w.AudioContext ?? (w as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (A) {
      w.AudioContext = class extends A {
        constructor(...args: ConstructorParameters<typeof AudioContext>) {
          super(...args);
          (w.__acCount as number)++;
        }
      };
    }
  });
  return errors;
}
const played = (page: Page) => page.evaluate(() => ((window as unknown as { __qrsSoundLog: { key: string }[] }).__qrsSoundLog ?? []).map((e) => e.key));
const contexts = (page: Page) => page.evaluate(() => (window as unknown as { __acCount: number }).__acCount);

async function openGreeting(page: Page, query: string) {
  await page.goto(`/lab/sound?${query}`);
  await expect(page.getByTestId("greeting-tap-to-open")).toBeVisible();
  // Let the idle preload fetch this greeting's sounds while it is sealed.
  await page.waitForResponse((r) => r.url().includes("/customer/sound/"), { timeout: 4_000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  expect(await contexts(page), "no AudioContext before the opening gesture").toBe(0);
  expect(await played(page)).toEqual([]);
  await page.getByTestId("greeting-tap-to-open").click();
}

async function toEnding(page: Page) {
  for (let i = 0; i < 8 && !(await page.getByTestId("greeting-ending-beat").isVisible()); i++) {
    await page.waitForTimeout(500);
    const next = page.getByTestId("greeting-continue");
    if (await next.isVisible()) await next.click();
  }
  await expect(page.getByTestId("greeting-ending-beat")).toBeVisible();
}

test.describe("motion sound", () => {
  for (const [theme, w] of Object.entries(WORLDS)) {
    test(`${theme}: cues follow the animation, once each, opening → finale`, async ({ page }) => {
      const errors = await instrument(page);
      await openGreeting(page, `theme=${theme}&film=0`);
      const envelope = audible(theme, ["seal-break", "flap-open", "letter-rise"]);
      const scene = audible(theme, COMPOSITION_CUES[w.composition]);
      await expect.poll(() => played(page), { timeout: 12_000 }).toEqual(expect.arrayContaining([...envelope, ...scene]));
      const opening = await played(page);
      expect(opening.slice(0, envelope.length), "envelope sounds in the CSS order").toEqual(envelope);
      expect(new Set(opening).size, "no cue played twice").toBe(opening.length);
      expect(await contexts(page)).toBe(1);
      await toEnding(page);
      const finale = audible(theme, FINALE_CUES[w.finale]).filter((e) => !opening.includes(e));
      if (finale.length) await expect.poll(() => played(page), { timeout: 10_000 }).toEqual(expect.arrayContaining(finale));
      expect(errors).toEqual([]);
    });
  }

  test("opening film adds one group sound (petals)", async ({ page }) => {
    await instrument(page);
    await openGreeting(page, "theme=romantic");
    await expect.poll(() => played(page), { timeout: 15_000 }).toContain("film-petals");
    expect((await played(page)).filter((k) => k === "film-petals")).toHaveLength(1);
  });

  test("replay starts a fresh sound lifecycle", async ({ page }) => {
    await instrument(page);
    await openGreeting(page, "theme=minimal&film=0");
    await toEnding(page);
    await expect(page.getByTestId("greeting-replay")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("greeting-replay").click();
    await page.getByTestId("greeting-tap-to-open").click();
    await expect.poll(async () => (await played(page)).filter((k) => k === "seal-break").length).toBe(2);
  });

  test("recipient mute: silent at once, remembered in the tab, accessible", async ({ page }) => {
    await instrument(page);
    await page.goto("/lab/sound?theme=romantic&film=0");
    const toggle = page.getByTestId("greeting-sound-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAccessibleName(/sound effects|ხმოვანი ეფექტები/i);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.getByTestId("greeting-tap-to-open").click();
    await page.waitForTimeout(5000);
    expect(await played(page)).toEqual([]);
    await page.reload();
    await expect(page.getByTestId("greeting-sound-toggle")).toHaveAttribute("aria-pressed", "false");
  });

  test("reduced motion: skipped animations make no sound", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await instrument(page);
    await openGreeting(page, "theme=sakura-dream");
    await expect(page.getByTestId("greeting-message-beat")).toBeVisible();
    await page.waitForTimeout(4000);
    expect(await played(page)).toEqual([]);
  });

  for (const q of ["flag=0", "legacy=1"]) {
    test(`no plan (${q}): no control, nothing fetched, nothing played`, async ({ page }) => {
      await instrument(page);
      const soundRequests: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("/customer/sound/") || /lib_sound_engine|sound\/engine/.test(r.url())) soundRequests.push(r.url());
      });
      await page.goto(`/lab/sound?theme=romantic&film=0&${q}`);
      await expect(page.getByTestId("sound-lab-plan")).toHaveText("no sound plan");
      await expect(page.getByTestId("greeting-sound-toggle")).toHaveCount(0);
      await page.getByTestId("greeting-tap-to-open").click();
      await expect(page.getByTestId("greeting-message-beat")).toBeVisible();
      await page.waitForTimeout(4500);
      expect(await played(page)).toEqual([]);
      expect(await contexts(page)).toBe(0);
      expect(soundRequests).toEqual([]);
    });
  }

  test("a sender's switched-off category stays silent", async ({ page }) => {
    await instrument(page);
    await openGreeting(page, "theme=romantic&film=0&preset=natural&vol=30&off=writing");
    await expect.poll(() => played(page), { timeout: 12_000 }).toContain("card-set");
    await page.waitForTimeout(1500);
    expect(await played(page)).not.toContain("ink");
  });

  test("a playing voice note or video keeps decorative sound quiet", async ({ page }) => {
    await instrument(page);
    await page.goto("/lab/sound?theme=sakura-dream&film=0");
    await page.getByTestId("greeting-tap-to-open").click();
    // Right as the letter arrives, recipient media starts playing inside the greeting.
    await page.evaluate(() => {
      const root = document.querySelector('[data-testid="greeting-renderer"]')!;
      const a = document.createElement("audio");
      a.src = "/customer/sound/close-soft.mp3";
      a.loop = true;
      a.volume = 0.01;
      root.appendChild(a);
      void a.play().catch(() => undefined);
    });
    await page.waitForTimeout(6000);
    const isPlaying = await page.evaluate(() => !(document.querySelector('[data-testid="greeting-renderer"] audio') as HTMLAudioElement).paused);
    test.skip(!isPlaying, "this browser would not autoplay the stand-in media element");
    const keys = await played(page);
    expect(keys.filter((k) => ["ink", "petals", "card-set", "seal-press"].includes(k))).toEqual([]);
  });

  test("hidden page: silence, and no sound again without a new gesture", async ({ page }) => {
    await instrument(page);
    await openGreeting(page, "theme=luxury-vintage&film=0");
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const at = (await played(page)).length;
    await page.waitForTimeout(5500);
    expect((await played(page)).length, "no cue while/after hidden until a gesture").toBe(at);
  });

  test("Scheduled Reveal stays silent while locked and at zero", async ({ page }) => {
    await instrument(page);
    await page.goto("/lab/countdown/scheduled?theme=romantic&in=3");
    await expect(page.getByTestId("scheduled-reveal")).toBeVisible();
    await page.waitForTimeout(5000);
    expect(await played(page)).toEqual([]);
    expect(await contexts(page)).toBe(0);
  });

  test("Create Your Own studio: sound panel, no sound on changes, Listen plays", async ({ page }) => {
    await instrument(page);
    await page.goto("/lab/create-your-own?part=opening");
    const panel = page.getByTestId("design-sound");
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("design-sound-switch")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("design-sound-preset-cinematic").click();
    await page.getByTestId("design-opening-effect").locator("button, [role=radio]").nth(1).click().catch(() => undefined);
    await page.waitForTimeout(3000);
    expect(await played(page), "changing settings plays nothing").toEqual([]);
    expect(await contexts(page)).toBe(0);
    await page.getByTestId("design-sound-listen").click();
    await expect.poll(() => played(page), { timeout: 10_000 }).toContain("demo-seal-break");
    await page.getByTestId("design-sound-switch").click();
    await expect(page.getByTestId("design-sound-presets")).toHaveCount(0);
  });

  for (const locale of ["ka", "en"]) {
    for (const width of [320, 360, 390, 430, 1280]) {
      test(`toggle fits the header (${locale}, ${width}px)`, async ({ page, context, baseURL }) => {
        await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: baseURL! }]);
        const consoleErrors: string[] = [];
        page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
        await page.setViewportSize({ width, height: width < 600 ? 740 : 800 });
        await page.goto("/lab/sound?theme=wedding&film=0");
        const toggle = page.getByTestId("greeting-sound-toggle");
        await expect(toggle).toBeVisible();
        await expect(toggle).toHaveAccessibleName(locale === "ka" ? "ხმოვანი ეფექტები" : "Sound effects");
        const box = (await toggle.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect((await toggle.locator("svg").boundingBox())!.width, "the speaker icon is drawn").toBeGreaterThan(10);
        await page.screenshot({ path: `test-results/motion-sound/toggle-${locale}-${width}.png` });
        expect(consoleErrors.filter((e) => !/DevTools|Download the React/.test(e))).toEqual([]);
      });
    }
  }
});

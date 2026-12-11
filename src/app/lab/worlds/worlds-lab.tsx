"use client";

import { DesignProvider } from "@/components/themes/design-context";
import { ThemeWorld } from "@/components/themes/theme-world";
import { DESIGN_PRESETS } from "@/lib/designs/custom-design";

/** Create Your Own shown dressed in the new materials (wine satin, a garden rose), as a sender might design it. */
const base = DESIGN_PRESETS["candlelit-evening"]!;
const SAMPLE_DESIGN = { ...base, background: { ...base.background, kind: "scene" as const, scene: "wine-satin" as const, artwork: "garden-rose" as const, dim: 0.05 } };

export function WorldsLab({ worlds, play, single }: { worlds: { id: string; opening: string; message: string }[]; play: boolean; single: boolean }) {
  return (
    <main style={{ display: "grid", gridTemplateColumns: single ? "720px" : "repeat(4, 360px)", gap: 24, padding: 24, background: "#111" }}>
      {worlds.map((w) => (
        <figure key={w.id} style={{ margin: 0 }} data-world={w.id}>
          <DesignProvider design={w.id === "create-your-own" ? SAMPLE_DESIGN : null}>
            <ThemeWorld themeKey={w.id} opening={w.opening} message={w.message} active={play} near />
          </DesignProvider>
          {!single && <figcaption style={{ color: "#aaa", font: "12px system-ui", marginTop: 6 }}>{w.id}</figcaption>}
        </figure>
      ))}
    </main>
  );
}

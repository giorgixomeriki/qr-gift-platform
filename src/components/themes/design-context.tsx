"use client";

import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from "react";
import { DEFAULT_DESIGN, designAttrs, designVars, type CustomDesign } from "@/lib/designs/custom-design";

/**
 * The sender's design for the "Create Your Own" world, handed to every
 * surface that draws it (ThemeWorld, the renderer's room and envelope, the
 * picker hero, the Studio preview) through one provider — so the sender's
 * preview and the recipient's greeting read the same document the same way.
 *
 * `backdropUrl` is the greeting's uploaded background: a short-lived signed
 * URL from the private media bucket (never stored in the design). It is
 * only ever used as an <img src>, never written into CSS.
 */
export type DesignRender = { design: CustomDesign; backdropUrl: string | null };

const DesignContext = createContext<DesignRender | null>(null);

export function DesignProvider({ design, backdropUrl, children }: { design: CustomDesign | null | undefined; backdropUrl?: string | null; children: ReactNode }) {
  const value = useMemo(() => ({ design: design ?? DEFAULT_DESIGN, backdropUrl: backdropUrl ?? null }), [design, backdropUrl]);
  return <DesignContext.Provider value={value}>{children}</DesignContext.Provider>;
}

/** The design in effect (the default design outside a provider, so a world always renders). */
export function useDesign(): DesignRender {
  return useContext(DesignContext) ?? { design: DEFAULT_DESIGN, backdropUrl: null };
}

/** Style + data attributes that dress an element in the design (only for the `studio` composition). */
export function useStudioProps(active: boolean): { style: CSSProperties; attrs: Record<string, string> } {
  const { design, backdropUrl } = useDesign();
  return useMemo(
    () => (active ? { style: designVars(design) as CSSProperties, attrs: designAttrs(design, !!backdropUrl) } : { style: {}, attrs: {} }),
    [active, design, backdropUrl],
  );
}

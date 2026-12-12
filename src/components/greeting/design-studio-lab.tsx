"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { BackButton, Mast, SigRoot } from "@/components/signature/chrome";
import { DESIGN_PRESETS, DEFAULT_DESIGN, type CustomDesign } from "@/lib/designs/custom-design";
import { CUSTOM_TEMPLATE_ID } from "@/lib/templates/catalog";
import { openingFilm } from "@/lib/designs/custom-design";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import { DesignStudio, type Backdrop } from "./design-studio";
import { GreetingRenderer, type GreetingRenderContent } from "./greeting-renderer";
import { resolveSoundPlan } from "@/lib/sound/vocabulary";

/**
 * Lab only (/lab/create-your-own): the real Design Studio and the real
 * renderer with persistence swapped for memory — for design review on a phone
 * without a QR card. Nothing here reaches the server.
 */
export function CreateYourOwnLab({ preset, view, motionSound = false }: { preset: string | null; view: "studio" | "recipient"; motionSound?: boolean }) {
  const t = useTranslations("themes");
  const [design, setDesign] = useState<CustomDesign>(structuredClone((preset && DESIGN_PRESETS[preset]) || DEFAULT_DESIGN));
  const [backdrop, setBackdrop] = useState<Backdrop>(null);
  const [watching, setWatching] = useState(view === "recipient");
  const content: GreetingRenderContent = {
    message: t(`${CUSTOM_TEMPLATE_ID}.sample`),
    photos: [],
    video: null,
    audio: null,
    design,
    backdrop: backdrop ? { url: backdrop.url } : null,
  };
  const save = useCallback(async () => {
    await new Promise((r) => setTimeout(r, 250));
    return true;
  }, []);
  const upload = useCallback(async (file: File, onProgress: (f: number) => void): Promise<Backdrop> => {
    onProgress(1);
    return { contentId: null, url: URL.createObjectURL(file) };
  }, []);
  const film = openingFilm(design);
  const opening = useC3Opening(film?.key ?? CUSTOM_TEMPLATE_ID, [], film?.variant, film?.palette);

  if (watching)
    return (
      <GreetingRenderer
        themeKey={CUSTOM_TEMPLATE_ID}
        content={content}
        mode="preview"
        openingInterlude={film ? opening : undefined}
        sound={resolveSoundPlan({ enabled: motionSound, templateId: CUSTOM_TEMPLATE_ID, settings: design.sound, legacy: false })}
        chrome={
          <button type="button" className="reveal__ghost reveal__ghost--chip" onClick={() => setWatching(false)} data-testid="lab-back">
            ←
          </button>
        }
      />
    );
  return (
    <SigRoot>
      <main className="sig-page cy-page">
        <Mast start={<BackButton onClick={() => history.back()} />} />
        <DesignStudio
          design={design}
          onChange={setDesign}
          backdrop={backdrop}
          onBackdropChange={setBackdrop}
          content={content}
          save={save}
          uploadBackdrop={upload}
          removeBackdrop={async () => {}}
          onContinue={() => setWatching(true)}
          motionSound={motionSound}
        />
      </main>
    </SigRoot>
  );
}

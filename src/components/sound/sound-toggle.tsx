"use client";

import { Volume2, VolumeX } from "lucide-react";
import "./sound.css";

/**
 * The recipient's sound control: one quiet round button in the greeting's
 * header, in the world's own ink, on every beat (sound can be turned off
 * before the envelope is even opened). A toggle button: its name says what it
 * controls, aria-pressed says whether it is on; the title repeats the state
 * for pointer users. Sound never carries information the screen doesn't show.
 */
export function SoundToggle({ muted, onToggle, labels }: { muted: boolean; onToggle: () => void; labels: { name: string; on: string; off: string } }) {
  return (
    <button
      type="button"
      className="reveal__ghost reveal__sound"
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={labels.name}
      title={muted ? labels.off : labels.on}
      data-testid="greeting-sound-toggle"
      data-muted={muted || undefined}
    >
      {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
    </button>
  );
}

"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MotionConfig, useReducedMotion } from "motion/react";
import { TextEffect } from "@/components/vendor/motion-primitives/text-effect";
import { Tilt } from "@/components/vendor/motion-primitives/tilt";
import Stack from "@/components/vendor/reactbits/stack";

/*
 * The home page's motion layer. Everything here is progressive: the server
 * renders the finished, still composition, and motion only adds to it after
 * hydration. Reduced motion (MotionConfig "user" + explicit checks) keeps
 * every element at rest.
 */

export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Motion Primitives Tilt, only for a fine pointer and never under reduced motion. */
export function TiltCard({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const [fine, setFine] = useState(false);
  useEffect(() => setFine(window.matchMedia("(hover: hover) and (pointer: fine)").matches), []);
  if (!fine || reduce) return <div className={className}>{children}</div>;
  return (
    <Tilt className={className} rotationFactor={6} springOptions={{ stiffness: 160, damping: 20, mass: 0.6 }}>
      {children}
    </Tilt>
  );
}

/** React Bits Stack: prints you can flick through, as a recipient would. */
export function PhotoStack({ cards, label }: { cards: ReactNode[]; label: string }) {
  return (
    <Stack
      cards={cards}
      layout="pile"
      spread={0.55}
      depth={0.4}
      radius={6}
      frame={8}
      frameColor="#fbf7f0"
      tilt={18}
      threshold={70}
      sendToBackOnClick
      label={label}
      className="hm-pstack"
    />
  );
}

/* ------------------------------------------- the demo's active moment */
const BeatContext = createContext(0);
export const BeatProvider = BeatContext.Provider;

/** The letter in the "Read" moment writes itself in, word by word, each time that moment opens. */
export function DemoLetterText({ text, beat, className }: { text: string; beat: number; className?: string }) {
  const active = useContext(BeatContext) === beat;
  const reduce = useReducedMotion();
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (active) setRound((r) => r + 1);
  }, [active]);
  if (reduce || round === 0) return <p className={className}>{text}</p>;
  return (
    <TextEffect key={round} per="word" preset="fade-in-blur" speedReveal={0.9} className={className}>
      {text}
    </TextEffect>
  );
}

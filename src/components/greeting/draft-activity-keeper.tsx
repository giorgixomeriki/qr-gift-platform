"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { touchDraftActivityAction } from "@/lib/greetings/actions";
import { buttonClasses } from "@/components/ui/button";

/** At most one activity ping per this many ms (the server allows 12 a minute). */
const PING_INTERVAL_MS = 45_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "input", "wheel", "touchstart", "touchmove"] as const;

/**
 * Keeps a physical card's draft alive while its sender is actually working on
 * it (migrations/0038, lib/greetings/draft-session.ts) and tells them when it
 * has expired.
 *
 * Only real input in a visible tab counts: a tap, a key, a scroll of the
 * preview, typing that the autosave has not sent yet. Nothing is sent on a
 * timer of its own, from a hidden tab, or while the page just sits open, so a
 * forgotten tab cannot hold the card. Saves, uploads and checkout steps keep
 * the draft alive on the server anyway; this covers the moments between them.
 *
 * The first input after the draft expired gets DRAFT_EXPIRED back and the
 * notice offers a fresh start on the same card.
 */
export function DraftActivityKeeper({ greetingId, publicToken, idleMinutes }: { greetingId: string; publicToken: string; idleMinutes: number }) {
  const t = useTranslations("sender.draftExpired");
  const [expired, setExpired] = useState(false);
  const lastSent = useRef(Date.now());
  const pending = useRef<number | null>(null);
  const inFlight = useRef(false);

  const send = useCallback(async () => {
    pending.current = null;
    if (inFlight.current || document.visibilityState !== "visible") return;
    inFlight.current = true;
    lastSent.current = Date.now();
    try {
      const result = await touchDraftActivityAction(greetingId);
      if (!result.ok && result.error === "DRAFT_EXPIRED") setExpired(true);
    } catch {
      // Offline or a deploy in between: the next input tries again.
      lastSent.current = 0;
    } finally {
      inFlight.current = false;
    }
  }, [greetingId]);

  useEffect(() => {
    if (expired) return;
    const onActivity = () => {
      if (document.visibilityState !== "visible" || pending.current !== null) return;
      const wait = lastSent.current + PING_INTERVAL_MS - Date.now();
      if (wait <= 0) void send();
      else pending.current = window.setTimeout(() => void send(), wait);
    };
    for (const type of ACTIVITY_EVENTS) document.addEventListener(type, onActivity, { capture: true, passive: true });
    return () => {
      for (const type of ACTIVITY_EVENTS) document.removeEventListener(type, onActivity, { capture: true });
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = null;
    };
  }, [expired, send]);

  if (!expired) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-6" data-testid="draft-expired">
      <div role="alertdialog" aria-modal="true" aria-labelledby="draft-expired-title" className="w-full max-w-sm rounded-2xl bg-white p-6 text-center text-neutral-900 shadow-xl">
        <h2 id="draft-expired-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-neutral-700">{t("body", { minutes: idleMinutes })}</p>
        <a href={`/g/${encodeURIComponent(publicToken)}`} className={buttonClasses({ variant: "primary", size: "md" }) + " mt-5 w-full"}>
          {t("restart")}
        </a>
      </div>
    </div>
  );
}

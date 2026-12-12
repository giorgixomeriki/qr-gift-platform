"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { openSenderLinkAction } from "@/lib/greetings/sender-access-actions";

/**
 * /my-gift#<token>: takes the token out of the address bar at once (so the
 * address can be shared or screenshotted without it), exchanges it for this
 * device's HttpOnly cookie and opens the private page.
 */
export function OpenSenderLink() {
  const t = useTranslations("senderAccess.open");
  const [state, setState] = useState<"opening" | "none" | "denied" | "limit" | "failed">("opening");
  const tokenRef = useRef<string | null>(null);

  const open = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return setState("none");
    setState("opening");
    const result = await openSenderLinkAction(token).catch(() => null);
    if (result?.ok) window.location.replace(result.href);
    else setState(result?.error === "denied" || result?.error === "limit" ? result.error : "failed");
  }, []);

  useEffect(() => {
    const take = () => {
      const token = window.location.hash.slice(1);
      if (token) {
        tokenRef.current = token;
        window.history.replaceState(null, "", window.location.pathname);
      }
      void open();
    };
    if (tokenRef.current === null) take();
    // The link pasted again into this very tab changes only the fragment.
    const onHash = () => window.location.hash.length > 1 && take();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [open]);

  return (
    <div className="sp sp--narrow" data-testid="sender-open" data-state={state} role="status" aria-live="polite">
      <h1 className="sp-title">{t(state === "opening" ? "title" : state === "denied" ? "deniedTitle" : "noneTitle")}</h1>
      {state !== "opening" && <p className="sp-lead">{t(state === "denied" ? "deniedBody" : state === "none" ? "noneBody" : state)}</p>}
      {(state === "limit" || state === "failed") && (
        <div className="sp-actions">
          <button type="button" className="sp-btn sp-btn--gold" onClick={() => void open()}>
            {t("retry")}
          </button>
        </div>
      )}
    </div>
  );
}

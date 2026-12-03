"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Copy } from "@phosphor-icons/react/dist/csr/Copy";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";

/** The recipient link with Copy and (where the device offers it) native Share. */
export function RecipientLink({
  url,
  labels,
}: {
  url: string;
  labels: { link: string; copy: string; copied: string; share: string; shareTitle: string; shareText: string };
}) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // navigator.share exists only on some devices; decided after mount so server and client markup agree.
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Older/locked-down browsers: select the text so the person can copy it themselves.
      inputRef.current?.select();
      document.execCommand?.("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  }

  async function share() {
    try {
      await navigator.share({ title: labels.shareTitle, text: labels.shareText, url });
    } catch {
      // Dismissed by the person, or refused: nothing to do.
    }
  }

  return (
    <div className="og-link">
      <label htmlFor="og-recipient-url">{labels.link}</label>
      <div className="og-link__row">
        <input id="og-recipient-url" ref={inputRef} readOnly value={url} onFocus={(e) => e.currentTarget.select()} data-testid="delivery-recipient-url" />
      </div>
      <div className="og-actions">
        <button type="button" className="og-btn og-btn--primary" onClick={copy} data-testid="delivery-copy">
          {copied ? <Check size={16} weight="bold" aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied ? labels.copied : labels.copy}
        </button>
        {canShare && (
          <button type="button" className="og-btn og-btn--outline" onClick={share} data-testid="delivery-share">
            <ShareNetwork size={16} aria-hidden />
            {labels.share}
          </button>
        )}
      </div>
      <p className="og-sr" role="status" aria-live="polite">
        {copied ? labels.copied : ""}
      </p>
    </div>
  );
}

/**
 * Waiting for the bank: re-render from the server every few seconds (the
 * server reads the database; nothing in the browser decides "paid"), on a
 * bounded schedule of about four minutes.
 */
export function PendingRefresh() {
  const router = useRouter();
  useEffect(() => {
    const delays = [3000, 4000, 5000, 8000, 10000, 15000, 20000, 30000, 30000, 60000, 60000];
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (i >= delays.length) return;
      timer = setTimeout(() => {
        router.refresh();
        i++;
        tick();
      }, delays[i]);
    };
    tick();
    return () => clearTimeout(timer);
  }, [router]);
  return null;
}

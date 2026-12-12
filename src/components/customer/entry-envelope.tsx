"use client";

import { SealedEnvelope } from "@/components/signature/chrome";

/**
 * Screen #1's object: the same photographic envelope and burgundy QR STARR seal the recipient opens
 * (SealedEnvelope + envelope-luxe.css — the artwork is reused, never redrawn), lying on the page's paper
 * in soft window light instead of the recipient's dark room. The card's line ("This card is waiting for
 * your words") is set live above it, so KA/EN stay real type.
 *
 * Decorative: the headline and the primary action carry the meaning.
 */
export function EntryEnvelope({ line, leaving = false, className = "" }: { line: string; leaving?: boolean; className?: string }) {
  return (
    <div className={`cx-envelope ${className}`} data-leaving={leaving || undefined} data-testid="entry-envelope">
      <p className="cx-envelope__line">{line}</p>
      <div className="cx-envelope__table" aria-hidden>
        <SealedEnvelope />
      </div>
    </div>
  );
}

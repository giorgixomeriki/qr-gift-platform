"use client";

import { createContext, useContext } from "react";
import type { QrChannel } from "@/lib/qr/resolve-state";

/**
 * How this greeting reaches the recipient — decides wording only.
 * PHYSICAL_PARTNER: a printed card handed over with a gift ("scan the card").
 * DIRECT_ONLINE (and future marketplace orders): a link, QR image or printable
 * card the sender shares themselves ("open the link"). Default = physical,
 * so any surface that doesn't set it keeps its existing copy.
 */
const GiftChannelContext = createContext<QrChannel>("PHYSICAL_PARTNER");

export function GiftChannelProvider({ channel, children }: { channel: QrChannel; children: React.ReactNode }) {
  return <GiftChannelContext.Provider value={channel}>{children}</GiftChannelContext.Provider>;
}

/** True when the greeting travels as a link rather than as a physical card. */
export function useIsLinkGift(): boolean {
  return useContext(GiftChannelContext) !== "PHYSICAL_PARTNER";
}

/** The message key to use: `key` for a printed card, `${key}Online` for a link gift. */
export function useChannelKey<K extends string>(key: K): K | `${K}Online` {
  return useIsLinkGift() ? `${key}Online` : key;
}

/** The raw channel, for the few places that differ by more than wording. */
export function useGiftChannel(): QrChannel {
  return useContext(GiftChannelContext);
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowClockwise } from "@phosphor-icons/react/dist/csr/ArrowClockwise";

/** Asks the server again (the database decides what is shown). */
export function RefreshStatus() {
  const t = useTranslations("senderAccess.page");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      className="sp-btn"
      disabled={pending}
      onClick={() => {
        setAsked(true);
        start(() => router.refresh());
      }}
      data-testid="sender-refresh"
    >
      <ArrowClockwise size={16} aria-hidden />
      <span role="status" aria-live="polite">
        {t(pending ? "refreshing" : asked ? "refreshed" : "refresh")}
      </span>
    </button>
  );
}

function format(iso: string, locale: string, timeZone?: string) {
  return new Intl.DateTimeFormat(locale === "ka" ? "ka-GE" : "en-GB", { dateStyle: "long", timeStyle: "short", timeZone }).format(new Date(iso));
}

/** A moment in the reader's own time zone (Tbilisi time until the page is interactive). */
export function LocalMoment({ iso, label }: { iso: string; label?: "reactionAt" }) {
  const locale = useLocale();
  const t = useTranslations("senderAccess.page");
  const [text, setText] = useState(() => format(iso, locale, "Asia/Tbilisi"));
  useEffect(() => setText(format(iso, locale)), [iso, locale]);
  return <time dateTime={iso}>{label ? t(label, { date: text }) : text}</time>;
}

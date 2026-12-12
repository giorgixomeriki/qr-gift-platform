"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { emailSenderLinkAction, setSenderEmailAction, startSenderEmailAction, verifySenderEmailAction } from "@/lib/greetings/sender-access-actions";

type ActionResult = { ok: true } | { ok: false; error: "denied" | "limit" | "failed" | "invalid" | "wrong" | "expired" | "no_link" } | null;

/**
 * Optional email: confirm the address with a code, then the private link is
 * sent to it and notifications are on. Addresses arrive here already masked.
 * `canSend` false (emails switched off): an address given earlier can still
 * be silenced or removed.
 */
export function SenderEmail({ greetingId, email, notify, pendingEmail, canSend }: { greetingId: string; email: string | null; notify: boolean; pendingEmail: string | null; canSend: boolean }) {
  const t = useTranslations("senderAccess.email");
  const router = useRouter();
  const [address, setAddress] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [restart, setRestart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  async function act<T extends ActionResult>(call: () => Promise<T>, done?: (r: NonNullable<T> & { ok: true }) => string | null) {
    setBusy(true);
    setNote(null);
    const r = await call().catch(() => null);
    if (r?.ok) {
      const text = done?.(r as NonNullable<T> & { ok: true });
      if (text) setNote({ text, bad: false });
      router.refresh();
    } else {
      setNote({ text: t(`errors.${r ? r.error : "failed"}`), bad: true });
      // Tries used up or expired: show what the server now says.
      if (r && !r.ok && r.error === "expired") router.refresh();
    }
    setBusy(false);
  }

  const waiting = pendingEmail && !restart;

  return (
    <section className="sp-card" aria-labelledby="sp-email-title" data-testid="sender-email" data-state={waiting ? "code" : email ? "verified" : "start"}>
      <h2 id="sp-email-title" className="sp-card__title">
        <EnvelopeSimple size={20} aria-hidden />
        {t("title")}
      </h2>
      <p className="sp-text">{t("lead")}</p>

      {email && !waiting && (
        <>
          <p className="sp-strong" data-testid="sender-email-address">
            {t("verified", { email })}
          </p>
          <p className="sp-text" data-testid="sender-email-notify">
            {t(notify ? "on" : "off")}
          </p>
          <div className="sp-actions">
            {(notify || canSend) && (
              <button type="button" className="sp-btn" disabled={busy} onClick={() => void act(() => setSenderEmailAction(greetingId, notify ? "off" : "on"))} data-testid="sender-email-toggle">
                {t(notify ? "turnOff" : "turnOn")}
              </button>
            )}
            {canSend && (
              <button type="button" className="sp-btn" disabled={busy} onClick={() => void act(() => emailSenderLinkAction(greetingId), () => t("linkSent"))} data-testid="sender-email-link">
                {t("sendLink")}
              </button>
            )}
            <button type="button" className="sp-btn" disabled={busy} onClick={() => void act(() => setSenderEmailAction(greetingId, "remove"))} data-testid="sender-email-remove">
              {t("remove")}
            </button>
          </div>
        </>
      )}

      {canSend && waiting && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              () => verifySenderEmailAction(greetingId, code),
              (r) => t("linkSent" in r && r.linkSent ? "linkSent" : "linkNotSent"),
            ).then(() => setCode(""));
          }}
        >
          <p className="sp-text">{t("codeSent", { email: pendingEmail })}</p>
          <label className="sp-label" htmlFor="sp-code">
            {t("codeLabel")}
          </label>
          <input id="sp-code" className="sp-input sp-input--code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={(e) => setCode(e.currentTarget.value)} data-testid="sender-email-code" />
          <div className="sp-actions">
            <button type="submit" className="sp-btn sp-btn--gold" disabled={busy} data-testid="sender-email-verify">
              {t("verify")}
            </button>
            <button type="button" className="sp-btn" disabled={busy} onClick={() => setRestart(true)}>
              {t("change")}
            </button>
          </div>
        </form>
      )}

      {canSend && !waiting && !email && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              () => startSenderEmailAction(greetingId, address, consent),
              () => {
                setRestart(false);
                return null;
              },
            );
          }}
        >
          <label className="sp-label" htmlFor="sp-email">
            {t("label")}
          </label>
          <input id="sp-email" className="sp-input" type="email" autoComplete="email" maxLength={254} required placeholder={t("placeholder")} value={address} onChange={(e) => setAddress(e.currentTarget.value)} data-testid="sender-email-input" />
          <label className="sp-consent">
            <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.currentTarget.checked)} data-testid="sender-email-consent" />
            <span>{t("consent")}</span>
          </label>
          <div className="sp-actions">
            <button type="submit" className="sp-btn sp-btn--gold" disabled={busy} data-testid="sender-email-start">
              {t(busy ? "sending" : "send")}
            </button>
          </div>
        </form>
      )}
      <p className="sp-status" role="status" aria-live="polite" data-bad={note?.bad || undefined} data-testid="sender-email-status">
        {note?.text ?? ""}
      </p>
    </section>
  );
}

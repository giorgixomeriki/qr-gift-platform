"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Copy } from "@phosphor-icons/react/dist/csr/Copy";
import { DownloadSimple } from "@phosphor-icons/react/dist/csr/DownloadSimple";
import { LockKey } from "@phosphor-icons/react/dist/csr/LockKey";
import { ensureSenderLinkAction, revokeSenderLinkAction, rotateSenderLinkAction, type SenderLinkResult } from "@/lib/greetings/sender-access-actions";
import "./sender.css";

type State = { kind: "loading" } | { kind: "ready"; url: string } | { kind: "exists" | "revoked" | "error" };

function stateOf(r: SenderLinkResult | null): State {
  if (!r?.ok) return { kind: "error" };
  return r.state === "ready" ? { kind: "ready", url: r.url } : { kind: r.state };
}

/**
 * The sender's private link: on the delivery page right after payment and on
 * the private page itself. A verified sender without one gets their first
 * link here; one that exists but isn't held by this browser is never
 * re-issued silently (that would break the copy they saved).
 * `manage`: replace it or turn it off, each behind a plain confirmation.
 */
export function PrivateLink({ greetingId, initialUrl, pageHref, manage }: { greetingId: string; initialUrl: string | null; pageHref?: string; manage?: { viaLink: boolean } }) {
  const t = useTranslations("senderAccess.link");
  const [state, setState] = useState<State>(initialUrl ? { kind: "ready", url: initialUrl } : { kind: "loading" });
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState<"rotate" | "revoke" | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const askedRef = useRef(false);

  const ensure = useCallback(async () => {
    setState({ kind: "loading" });
    setState(stateOf(await ensureSenderLinkAction(greetingId).catch(() => null)));
  }, [greetingId]);

  useEffect(() => {
    if (initialUrl || askedRef.current) return;
    askedRef.current = true;
    void ensure();
  }, [initialUrl, ensure]);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      inputRef.current?.select();
      document.execCommand?.("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  }

  /** A phone's share sheet (Notes, Files, mail to self); elsewhere a small text file. */
  async function save(url: string) {
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: t("saveTitle"), text: t("saveTitle"), url }).catch(() => undefined);
      return;
    }
    const href = URL.createObjectURL(new Blob([`${t("saveFile")}\r\n\r\n${url}\r\n`], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = "qr-starr-private-link.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  async function confirm(what: "rotate" | "revoke") {
    setBusy(true);
    setNote(null);
    if (what === "rotate") {
      const r = await rotateSenderLinkAction(greetingId).catch(() => null);
      if (r?.ok) {
        setState(stateOf(r));
        setNote(t("rotated"));
      } else setNote(t(r?.error === "denied" ? "denied" : r?.error === "limit" ? "limit" : "error"));
    } else {
      const r = await revokeSenderLinkAction(greetingId).catch(() => null);
      if (r?.ok) setState({ kind: "revoked" });
      else setNote(t(r?.error === "denied" ? "denied" : r?.error === "limit" ? "limit" : "error"));
    }
    setAsk(null);
    setBusy(false);
  }

  return (
    <section className="sp-card sp-card--key" aria-labelledby="sp-private-title" data-testid="private-link" data-state={state.kind}>
      <h2 id="sp-private-title" className="sp-card__title">
        <LockKey size={20} aria-hidden />
        {t("title")}
      </h2>
      <p className="sp-text">{t("lead")}</p>

      {state.kind === "ready" && (
        <>
          <label className="sp-label" htmlFor="sp-private-url">
            {t("label")}
          </label>
          <input id="sp-private-url" ref={inputRef} className="sp-input sp-input--mono" readOnly value={state.url} onFocus={(e) => e.currentTarget.select()} data-testid="private-link-url" />
          <div className="sp-actions">
            <button type="button" className="sp-btn sp-btn--gold" onClick={() => void save(state.url)} data-testid="private-link-save">
              <DownloadSimple size={16} aria-hidden />
              {t("save")}
            </button>
            <button type="button" className="sp-btn" onClick={() => void copy(state.url)} data-testid="private-link-copy">
              {copied ? <Check size={16} weight="bold" aria-hidden /> : <Copy size={16} aria-hidden />}
              {t(copied ? "copied" : "copy")}
            </button>
          </div>
        </>
      )}
      <p className="sp-warn" data-testid="private-link-warning">
        {t("warning")}
      </p>

      {state.kind === "loading" && (
        <p className="sp-text" role="status">
          {t("loading")}
        </p>
      )}
      {(state.kind === "exists" || state.kind === "revoked") && <p className="sp-text">{t(state.kind)}</p>}
      {state.kind === "error" && (
        <div className="sp-actions">
          <p className="sp-text">{t("error")}</p>
          <button type="button" className="sp-btn" onClick={() => void ensure()}>
            {t("retry")}
          </button>
        </div>
      )}

      {pageHref && (
        <a className="sp-link" href={pageHref} data-testid="private-page-open">
          {t("page")}
        </a>
      )}

      {(manage || state.kind === "exists") && state.kind !== "loading" && (
        <details className="sp-manage" open={state.kind === "exists" || state.kind === "revoked" || undefined}>
          <summary>{t("manage")}</summary>
          {ask ? (
            <div role="alertdialog" aria-labelledby="sp-ask" className="sp-ask">
              <p id="sp-ask" className="sp-text">
                {t(ask === "rotate" ? "rotateAsk" : "revokeAsk")}
                {ask === "revoke" && manage?.viaLink ? ` ${t("revokeAskHere")}` : ""}
              </p>
              <div className="sp-actions">
                <button type="button" className="sp-btn sp-btn--gold" disabled={busy} onClick={() => void confirm(ask)} data-testid="private-link-confirm">
                  {t("yes")}
                </button>
                <button type="button" className="sp-btn" disabled={busy} onClick={() => setAsk(null)}>
                  {t("no")}
                </button>
              </div>
            </div>
          ) : (
            <div className="sp-actions">
              <button type="button" className="sp-btn" onClick={() => setAsk("rotate")} data-testid="private-link-rotate">
                {t("rotate")}
              </button>
              {manage && state.kind !== "revoked" && (
                <button type="button" className="sp-btn" onClick={() => setAsk("revoke")} data-testid="private-link-revoke">
                  {t("revoke")}
                </button>
              )}
            </div>
          )}
        </details>
      )}
      <p className="sp-status" role="status" aria-live="polite" data-testid="private-link-status">
        {note ?? (copied ? t("copied") : "")}
      </p>
    </section>
  );
}

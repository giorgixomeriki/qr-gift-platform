"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { setReactionAction } from "@/lib/greetings/reaction-actions";
import { renewSenderAccessAction } from "@/lib/greetings/sender-actions";
import "./recipient-reactions.css";

const REACTIONS = ["heart", "love", "happy", "emotional", "thankful", "magical"] as const;
type Reaction = (typeof REACTIONS)[number];
const REPLY_MAX = 280;

/** Original line glyphs in the night-and-gold voice (no emoji). */
export function ReactionGlyph({ kind }: { kind: Reaction }) {
  const p: Record<Reaction, React.ReactNode> = {
    heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
    love: (
      <>
        <path d="M9.5 18s-5.5-3.4-5.5-7.8a3.1 3.1 0 0 1 5.5-2 3.1 3.1 0 0 1 5.5 2" />
        <path d="M15 20.5s-4.6-2.9-4.6-6.4a2.6 2.6 0 0 1 4.6-1.7 2.6 2.6 0 0 1 4.6 1.7c0 3.5-4.6 6.4-4.6 6.4z" />
      </>
    ),
    happy: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 13.5c1.8 2.4 5.2 2.4 7 0M9 9.5h.01M15 9.5h.01" />
      </>
    ),
    emotional: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M9 15.5c1.6-1.4 4.4-1.4 6 0M8.6 9.8h1.8M13.6 9.8h1.8M9.6 11.6c-.6 1-.6 1.8 0 2.2" />
      </>
    ),
    thankful: <path d="M12 8.5c1-2.2 4.5-2 4.5.8 0 2-2.6 3.6-4.5 5-1.9-1.4-4.5-3-4.5-5 0-2.8 3.5-3 4.5-.8zM4 14l3.5 3.2c.6.5 1.3.8 2 .8H16l4-3" />,
    magical: <path d="M12 3.5l1.6 4.9 4.9 1.6-4.9 1.6L12 16.5l-1.6-4.9L5.5 10l4.9-1.6zM18.5 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rr__glyph">
      {p[kind]}
    </svg>
  );
}

/**
 * "How did this make you feel?" — shown to the recipient only after the
 * greeting has ended, never over its opening or content. Optional, no
 * account, nothing personal asked; the reaction can be changed, and an
 * optional short reply sent with it. Only the original sender can read it
 * (lib/greetings/reactions.ts).
 */
export function RecipientReactions({ publicToken, preview = false }: { publicToken?: string; preview?: boolean }) {
  const t = useTranslations("greeting.reactions");
  const [chosen, setChosen] = useState<Reaction | null>(null);
  const [reply, setReply] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send(reaction: Reaction, text = reply) {
    setChosen(reaction);
    // The sender's preview of the panel: choices respond, nothing is sent.
    if (preview || !publicToken) return;
    setState("sending");
    setError(null);
    const result = await setReactionAction(publicToken, { reaction, reply: text }).catch(() => null);
    if (result?.ok) setState("sent");
    else {
      setState("error");
      setError(t(`errors.${result?.ok === false ? result.error : "failed"}`));
    }
  }

  return (
    <section className="rr" aria-labelledby="rr-title" data-preview={preview || undefined} data-testid={preview ? "reactions-preview" : "recipient-reactions"}>
      <h2 id="rr-title" className="rr__title">
        {t("title")}
      </h2>
      <div className="rr__row" role="radiogroup" aria-labelledby="rr-title">
        {REACTIONS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={chosen === r}
            className="rr__btn"
            onClick={() => void send(r)}
            disabled={state === "sending"}
            data-testid={`reaction-${r}`}
          >
            <ReactionGlyph kind={r} />
            <span>{t(`kinds.${r}`)}</span>
          </button>
        ))}
      </div>
      {chosen && (
        <form
          className="rr__reply"
          onSubmit={(e) => {
            e.preventDefault();
            void send(chosen, reply);
          }}
        >
          <label className="rr__label" htmlFor="rr-reply">
            {t("replyLabel")}
          </label>
          <textarea id="rr-reply" rows={2} maxLength={REPLY_MAX} value={reply} onChange={(e) => setReply(e.currentTarget.value)} placeholder={t("replyPlaceholder")} data-testid="reaction-reply" />
          <button type="submit" className="reveal__ghost" disabled={preview || state === "sending" || !reply.trim()} data-testid="reaction-reply-send">
            {t("sendReply")}
          </button>
        </form>
      )}
      <p className="rr__status" role="status" aria-live="polite" data-testid="reaction-status">
        {preview ? t("previewNote") : state === "sent" ? t("sent") : state === "error" ? error : chosen ? "" : t("hint")}
      </p>
    </section>
  );
}

/** The sender's view: the recipient's reaction and reply (their own greeting only). */
export function SenderReactionNote({ reaction, reply }: { reaction: Reaction; reply: string | null }) {
  const t = useTranslations("greeting.reactions");
  return (
    <div className="rr-note" data-testid="sender-reaction">
      <ReactionGlyph kind={reaction} />
      <div>
        <p className="rr-note__title">{t("senderTitle", { reaction: t(`kinds.${reaction}`) })}</p>
        {reply && <p className="rr-note__reply">“{reply}”</p>}
      </div>
    </div>
  );
}

/**
 * The original sender's place for the reaction: their own greeting's sender
 * note (on /g/<token> in the browser that made it) and the online gift's
 * delivery page. Shows the reaction and reply once there is one; until then
 * says where it will appear, with a preview of what the recipient is offered.
 * It also keeps the sender's access alive across browser restarts
 * (renewSenderAccessAction re-issues their own verified cookie).
 */
export function SenderReactionsCard({ greetingId, reaction, tone = "paper" }: { greetingId: string; reaction: { reaction: Reaction; reply: string | null } | null; tone?: "paper" | "page" }) {
  const t = useTranslations("greeting.reactions");
  const [showPreview, setShowPreview] = useState(false);
  useEffect(() => {
    void renewSenderAccessAction(greetingId).catch(() => undefined);
  }, [greetingId]);
  return (
    <div className="rr-card" data-tone={tone} data-testid="sender-reactions">
      <p className="rr-card__title">{t("senderHeading")}</p>
      {reaction ? (
        <SenderReactionNote reaction={reaction.reaction} reply={reaction.reply} />
      ) : (
        <>
          <p className="rr-card__empty" data-testid="sender-reaction-empty">
            {t("senderEmpty")}
          </p>
          <button type="button" className="rr-card__toggle" aria-expanded={showPreview} onClick={() => setShowPreview((v) => !v)} data-testid="sender-reaction-preview-toggle">
            {t(showPreview ? "previewHide" : "previewShow")}
          </button>
          {showPreview && <RecipientReactions preview />}
        </>
      )}
    </div>
  );
}

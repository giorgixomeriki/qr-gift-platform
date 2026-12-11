"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import { writeGreetingAction } from "@/lib/greetings/writer-actions";
import "./personal-style-panel.css";

const OCCASIONS = ["birthday", "wedding", "anniversary", "christmas", "new-year", "gratitude", "congratulations", "apology", "romantic"] as const;
const RELATIONSHIPS = ["partner", "spouse", "parent", "child", "sibling", "friend", "colleague", "grandparent", "other"] as const;
const TONES = ["romantic", "emotional", "friendly", "humorous", "formal", "heartfelt"] as const;
const LENGTHS = ["short", "medium", "long"] as const;
type Action = "generate" | "regenerate" | "shorter" | "more-emotional" | "more-personal";

/**
 * "Help me write" — the optional AI writing assistant (lib/ai/writer.ts,
 * AI_WRITER_ENABLED). Closed by default and never in the way: the sender's
 * own letter is untouched until they press Insert (add below) or Replace —
 * nothing is ever written into it automatically. The suggestion is editable
 * before it goes in.
 */
export function WritingAssistant({ greetingId, message, onInsert, limit }: { greetingId: string; message: string; onInsert: (text: string) => void; limit: number }) {
  const t = useTranslations("wizard.writer");
  const locale = useLocale();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [occasion, setOccasion] = useState<(typeof OCCASIONS)[number]>("birthday");
  const [relationship, setRelationship] = useState<(typeof RELATIONSHIPS)[number]>("friend");
  const [tone, setTone] = useState<(typeof TONES)[number]>("heartfelt");
  const [length, setLength] = useState<(typeof LENGTHS)[number]>("medium");
  const [language, setLanguage] = useState<"ka" | "en">(locale === "en" ? "en" : "ka");
  const [context, setContext] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function run(action: Action) {
    setBusy(action);
    setError(null);
    setDone(false);
    const result = await writeGreetingAction(greetingId, { occasion, relationship, tone, length, language, context, draft: action === "generate" || action === "regenerate" ? "" : draft, action }).catch(() => null);
    setBusy(null);
    if (result?.ok) setDraft(result.text);
    else setError(t(`errors.${result?.error ?? "failed"}`));
  }

  const fitsAdd = (message.trim() ? message.trimEnd().length + 2 : 0) + draft.trim().length <= limit;

  return (
    <section className="ps aw" data-open={open || undefined} data-testid="writing-assistant">
      <button type="button" className="ps__toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((o) => !o)} data-testid="writing-assistant-toggle">
        <Sparkles className="size-4" aria-hidden />
        <span className="ps__toggle-text">
          <span>{t("title")}</span>
          <small>{t("subtitle")}</small>
        </span>
        <ChevronDown className="ps__chev size-4" aria-hidden />
      </button>
      {open && (
        <div id={`${id}-body`} className="ps__body">
          <div className="aw__grid">
            <Select label={t("occasion")} value={occasion} options={OCCASIONS} name={(v) => t(`occasions.${v}`)} onChange={setOccasion} testId="aw-occasion" />
            <Select label={t("relationship")} value={relationship} options={RELATIONSHIPS} name={(v) => t(`relationships.${v}`)} onChange={setRelationship} testId="aw-relationship" />
            <Select label={t("tone")} value={tone} options={TONES} name={(v) => t(`tones.${v}`)} onChange={setTone} testId="aw-tone" />
            <Select label={t("length")} value={length} options={LENGTHS} name={(v) => t(`lengths.${v}`)} onChange={setLength} testId="aw-length" />
            <Select label={t("language")} value={language} options={["ka", "en"] as const} name={(v) => (v === "ka" ? "ქართული" : "English")} onChange={setLanguage} testId="aw-language" />
          </div>
          <label className="ps__group ps__sign">
            <span className="ps__legend">{t("context")}</span>
            <textarea className="aw__text" rows={2} maxLength={400} value={context} placeholder={t("contextPlaceholder")} onChange={(e) => setContext(e.currentTarget.value)} data-testid="aw-context" />
          </label>
          <button type="button" className="sig-cta aw__go" onClick={() => void run(draft ? "regenerate" : "generate")} disabled={!!busy} data-testid="aw-generate">
            {busy === "generate" || busy === "regenerate" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
            {draft ? t("regenerate") : t("generate")}
          </button>
          {error && (
            <p className="ps__note" role="alert" data-testid="aw-error">
              {error}
            </p>
          )}
          {draft && (
            <div className="aw__result" aria-live="polite">
              <label className="ps__group ps__sign">
                <span className="ps__legend">{t("suggestion")}</span>
                <textarea className="aw__text aw__text--draft" rows={6} maxLength={limit} value={draft} onChange={(e) => setDraft(e.currentTarget.value)} data-testid="aw-draft" />
              </label>
              <div className="aw__refine">
                {(["shorter", "more-emotional", "more-personal"] as const).map((a) => (
                  <button key={a} type="button" className="ps__chip" onClick={() => void run(a)} disabled={!!busy} data-testid={`aw-${a}`}>
                    {busy === a && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                    {t(`refine.${a}`)}
                  </button>
                ))}
              </div>
              <div className="aw__insert">
                {message.trim() ? (
                  <>
                    <button type="button" className="ps__chip" disabled={!fitsAdd} onClick={() => (onInsert(`${message.trimEnd()}\n\n${draft.trim()}`), setDone(true))} data-testid="aw-append">
                      {t("append")}
                    </button>
                    <button type="button" className="ps__chip" onClick={() => (onInsert(draft.trim()), setDone(true))} data-testid="aw-replace">
                      {t("replace")}
                    </button>
                  </>
                ) : (
                  <button type="button" className="sig-cta" onClick={() => (onInsert(draft.trim()), setDone(true))} data-testid="aw-insert">
                    {t("insert")}
                  </button>
                )}
              </div>
              {done && (
                <p className="ps__note" role="status" data-testid="aw-inserted">
                  {t("inserted")}
                </p>
              )}
              <p className="ps__note">{t("review")}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Select<T extends string>({ label, value, options, name, onChange, testId }: { label: string; value: T; options: readonly T[]; name: (v: T) => string; onChange: (v: T) => void; testId: string }) {
  return (
    <label className="aw__field">
      <span className="ps__legend">{label}</span>
      <select value={value} onChange={(e) => onChange(e.currentTarget.value as T)} data-testid={testId}>
        {options.map((o) => (
          <option key={o} value={o}>
            {name(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

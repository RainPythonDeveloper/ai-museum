"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { highlightSource, QuoteMark } from "@/components/citations/CitationChip";
import type { GuideAge, GuideMode, GuideTurn } from "@/lib/guide/prompt";
import type { GuideClaim } from "@/lib/guide/verify-claims";
import { t } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { storyLabels, type QuoteSource } from "@/lib/stories/labels";

type Message =
  | { id: number; role: "visitor"; text: string }
  | { id: number; role: "guide"; claims: GuideClaim[]; source: QuoteSource }
  | { id: number; role: "refusal" | "error"; text: string };

type NewMessage = Message extends infer M ? (M extends Message ? Omit<M, "id"> : never) : never;

interface GuideResponse {
  answer?: { kind: "answer"; claims: GuideClaim[] } | { kind: "refusal"; message: string };
  source?: { kind: QuoteSource };
  error?: { message: string };
}

const AGES: { id: GuideAge; key: "guideAgeChild" | "guideAgeAdult" }[] = [
  { id: "child", key: "guideAgeChild" },
  { id: "adult", key: "guideAgeAdult" },
];
const SUGGESTIONS = ["guideSuggest1", "guideSuggest2", "guideSuggest3"] as const;

/** Dark glass surface shared by the bar and the sheet; matches the docked mini player. */
const GLASS = "bg-[rgb(11_22_40/0.9)] backdrop-blur-xl backdrop-saturate-150 shadow-[0_18px_40px_-14px_rgb(8_16_32/0.6),inset_0_0_0_1px_rgb(255_255_255/0.1)]";

/** What the model sees of the chat: questions and the guide's verified sentences, never errors. */
function toHistory(messages: Message[]): GuideTurn[] {
  return messages.flatMap((m): GuideTurn[] => {
    if (m.role === "visitor") return [{ role: "visitor", text: m.text }];
    if (m.role === "guide") return [{ role: "guide", text: m.claims.map((c) => c.text).join(" ") }];
    if (m.role === "refusal") return [{ role: "guide", text: m.text }];
    return [];
  });
}

/**
 * The guide's question bar under the mini player (pattern: Mindtrip ask bar) and its chat sheet.
 * Every guide sentence has a "Source" toggle that reveals the verbatim museum quote it rests on.
 */
export function GuideBar({ exhibitId, lang }: { exhibitId: string; lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [age, setAge] = useState<GuideAge>("adult");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const nextId = useRef(1);
  const scroller = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  async function send(mode: GuideMode, question?: string) {
    if (busy) return;
    const history = toHistory(messages);
    const push = (m: NewMessage) => setMessages((list) => [...list, { ...m, id: nextId.current++ } as Message]);
    push({ role: "visitor", text: mode === "story" ? t("guideStoryRequest", lang) : (question ?? "") });
    setBusy(true);
    try {
      const res = await fetch("/api/guide", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ exhibit: exhibitId, lang, mode, age, question, history }),
      });
      const data = (await res.json().catch(() => ({}))) as GuideResponse;
      if (data.answer?.kind === "answer") push({ role: "guide", claims: data.answer.claims, source: data.source?.kind ?? "original" });
      else if (data.answer?.kind === "refusal") push({ role: "refusal", text: data.answer.message });
      else push({ role: "error", text: data.error?.message ?? t("guideNetworkError", lang) });
    } catch {
      push({ role: "error", text: t("guideNetworkError", lang) });
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    void send("ask", q);
  }

  const sheet = open && (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <button type="button" aria-label={t("guideClose", lang)} onClick={close} className="absolute inset-0 bg-black/55" tabIndex={-1} />
      <div className={`relative flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-t-[28px] text-white ${GLASS}`}>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-white/25" aria-hidden />
        <header className="flex items-center justify-between gap-3 px-5 pt-2">
          <h2 id="guide-title" className="flex items-center gap-2 font-serif text-xl font-semibold">
            <SparkIcon className="h-5 w-5 text-gold" />
            {t("guideTitle", lang)}
          </h2>
          <button
            ref={closeBtn}
            type="button"
            onClick={close}
            aria-label={t("guideClose", lang)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <p className="mx-5 mt-2 flex items-start gap-2 rounded-xl bg-white/8 px-3 py-2 text-xs text-white/80">
          <ShieldIcon className="mt-px h-4 w-4 shrink-0 text-[#e9c77a]" />
          {t("guideNote", lang)}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2 px-5">
          <span className="sr-only" id="guide-age">
            {t("guideAge", lang)}
          </span>
          <div role="radiogroup" aria-labelledby="guide-age" className="flex rounded-full bg-white/10 p-1 text-sm">
            {AGES.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={age === a.id}
                onClick={() => setAge(a.id)}
                className={`rounded-full px-3 py-1.5 transition ${age === a.id ? "bg-white font-semibold text-lapis-deep" : "text-white/75"}`}
              >
                {t(a.key, lang)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => send("story")}
            disabled={busy}
            className="ml-auto flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
          >
            <SparkIcon className="h-4 w-4" />
            {t("guideStory", lang)}
          </button>
        </div>

        <div ref={scroller} className="mt-3 min-h-[120px] flex-1 space-y-3 overflow-y-auto px-5 pb-3" aria-live="polite">
          {messages.map((m) => (
            <MessageView key={m.id} message={m} lang={lang} onJump={close} />
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-sm text-white/70" role="status">
              <span className="flex gap-1 rounded-2xl rounded-bl-md bg-white/10 px-3 py-3" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <i key={i} className="h-2 w-2 animate-bounce rounded-full bg-[#e9c77a]" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </span>
              <span>{t("guideTyping", lang)}</span>
            </div>
          )}
        </div>

        <div className="border-t border-white/10 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="-mx-5 mb-2 flex gap-2 overflow-x-auto px-5 pb-1">
            {SUGGESTIONS.map((key) => (
              <button
                key={key}
                type="button"
                disabled={busy}
                onClick={() => send("ask", t(key, lang))}
                className="shrink-0 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 text-sm text-white/90 transition hover:bg-white/15 disabled:opacity-60"
              >
                {t(key, lang)}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              placeholder={t("guidePlaceholder", lang)}
              aria-label={t("guidePlaceholder", lang)}
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-4 py-3 text-base text-white placeholder:text-white/50 outline-none focus:border-[#e9c77a]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={t("guideSend", lang)}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e9c77a] text-[#1f1707] transition disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`flex w-full items-center gap-3 rounded-full py-2 pr-2 pl-4 text-left text-white ${GLASS}`}
      >
        <SparkIcon className="h-5 w-5 shrink-0 text-gold" />
        <span className="flex-1 truncate text-[15px] text-white/80">{t("guideAsk", lang)}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-lapis-deep" aria-hidden>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
        </span>
      </button>
      {typeof document !== "undefined" && sheet ? createPortal(sheet, document.body) : null}
    </>
  );
}

function MessageView({ message, lang, onJump }: { message: Message; lang: Lang; onJump: () => void }) {
  if (message.role === "visitor") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md border border-white/15 bg-white/15 px-4 py-2.5 text-[15px] text-white">{message.text}</p>
      </div>
    );
  }
  if (message.role === "guide") {
    return (
      <div className="max-w-[92%] space-y-3 rounded-2xl rounded-bl-md bg-white/10 px-4 py-3 font-serif text-[16px] leading-relaxed text-white">
        {message.claims.map((c, i) => (
          <div key={i}>
            <p>{c.text}</p>
            <SourceToggle quote={c.quote} source={message.source} lang={lang} onJump={onJump} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <p
      className={`max-w-[92%] rounded-2xl rounded-bl-md px-4 py-3 text-[15px] ${
        message.role === "refusal" ? "bg-gold/25 text-white" : "bg-danger/30 text-white"
      }`}
    >
      {message.text}
    </p>
  );
}

/** "Source" chip: tap to reveal the verbatim quote, then jump to it in the card's text. */
function SourceToggle({ quote, source, lang, onJump }: { quote: string; source: QuoteSource; lang: Lang; onJump: () => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const labels = storyLabels(lang);
  return (
    <div className="mt-1.5 font-sans">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-[#e9c77a] transition hover:bg-white/20"
      >
        <QuoteMark className="h-3.5 w-3.5" />
        {t("guideSource", lang)}
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id={panelId} className="mt-2 rounded-xl border-l-2 border-gold bg-black/25 px-3 py-2 text-sm text-white/85">
          <p className="text-[11px] tracking-wide text-white/55 uppercase">{labels.from[source]}</p>
          <q className="mt-1 block font-serif italic">{quote}</q>
          <button
            type="button"
            onClick={() => {
              onJump();
              // A quote that skips words ("…") is highlighted by its first fragment.
              highlightSource(quote.split(/\s*(?:\.\.\.|…)\s*/)[0]);
            }}
            className="mt-1.5 text-xs font-semibold text-gold underline-offset-2 hover:underline"
          >
            {labels.showInText} →
          </button>
        </div>
      )}
    </div>
  );
}

function SparkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2l1.8 5.6L19.5 9l-5.7 1.5L12 16l-1.8-5.5L4.5 9l5.7-1.4L12 2zm7 12l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z" />
    </svg>
  );
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

"use client";
// "Ask the guide" sheet of the kiosk: a chat about the current exhibit over POST /api/guide.
// Every guide sentence passed verifyClaims on the server; tapping it reveals the museum quote it rests on.
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState, useSyncExternalStore, type JSX } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowUp, BookOpen, Info, Quote, RotateCw, ShieldCheck, X } from "lucide-react";
import { EASE_OUT, GLASS_DARK, INTERACTIVE_ATTR, SPRING, SPRING_SNAPPY } from "@/components/kiosk/kiosk-ui";
import type { Exhibit } from "@/lib/exhibits/types";
import { textFor } from "@/lib/exhibits/view";
import { GUIDE_UNAVAILABLE } from "@/lib/guide/messages";
import type { GuideTurn } from "@/lib/guide/prompt";
import { MAX_QUESTION_CHARS } from "@/lib/guide/request";
import type { GuideClaim } from "@/lib/guide/verify-claims";
import type { Lang } from "@/lib/i18n/locales";
import {
  canRetry,
  emptyThread,
  guideRequestBody,
  historyFor,
  isBlocked,
  outcomeFromResponse,
  remainingChips,
  threadKey,
  threadReducer,
  type ChatRequest,
  type ChipId,
  type Outcome,
  type ThreadMessage,
} from "@/lib/kiosk-chat/thread";

type Text = Record<Lang, string>;

const S = {
  label: { kk: "Гидке сұрақ", ru: "Вопрос гиду", en: "Ask the guide" },
  close: { kk: "Жабу", ru: "Закрыть", en: "Close" },
  fromText: { kk: "Музей мәтінінен", ru: "Из текста музея", en: "From the museum text" },
  noteTouch: {
    kk: "Гид тек музей мәтіні бойынша жауап береді. Дәйексөзді көру үшін сөйлемді түртіңіз.",
    ru: "Гид отвечает только по тексту музея. Нажмите на фразу, чтобы увидеть цитату.",
    en: "The guide answers only from the museum's text. Tap a sentence to see its quote.",
  },
  noteGesture: {
    kk: "Гид тек музей мәтіні бойынша жауап береді. Дәйексөзді көру үшін сөйлемді шымшыңыз.",
    ru: "Гид отвечает только по тексту музея. Щипок по фразе покажет цитату.",
    en: "The guide answers only from the museum's text. Pinch a sentence to see its quote.",
  },
  typing: { kk: "Гид музей мәтінін қарап жатыр", ru: "Гид сверяется с текстом музея", en: "The guide is checking the museum text" },
  placeholder: { kk: "Сұрағыңызды жазыңыз", ru: "Задайте свой вопрос", en: "Ask your own question" },
  send: { kk: "Жіберу", ru: "Отправить", en: "Send" },
  retry: { kk: "Қайта сұрау", ru: "Спросить ещё раз", en: "Ask again" },
  notConfigured: {
    kk: "Бұл экранда гид әлі қосылмаған. Экспонат туралы мәтінді карточкадан оқи аласыз.",
    ru: "Гид на этом экране пока не подключён. Текст об экспонате можно прочитать на карточке.",
    en: "The guide is not set up on this screen yet. You can still read about the exhibit on its card.",
  },
} satisfies Record<string, Text>;

const CHIP_TEXT: Record<ChipId, Text> = {
  story: { kk: "Әңгімелеп беріңізші", ru: "Расскажите историю", en: "Tell me the story" },
  when: { kk: "Бұл қашан салынған?", ru: "Когда это построено?", en: "When was it built?" },
  who: { kk: "Бұл кімге арналған?", ru: "Кому это посвящено?", en: "Who is it dedicated to?" },
  special: { kk: "Мұның ерекшелігі неде?", ru: "Что здесь особенного?", en: "What makes it special?" },
};

const DWELL = { [INTERACTIVE_ATTR]: "" };
/** Bright gold for small type on dark glass (the --gold token is too dark at this size). */
const GOLD = "text-[#e9c77a]";
const NO_SCROLLBAR = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
/** The guide can take a while; past this the visitor gets a calm "ask again". */
const REQUEST_TIMEOUT_MS = 45_000;

const PHONE_QUERY = "(max-width: 767px)";
const subscribePhone = (onChange: () => void) => {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const usePhone = () =>
  useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );

async function askApi(exhibitId: string, lang: Lang, request: ChatRequest, history: GuideTurn[]): Promise<Outcome> {
  try {
    const res = await fetch("/api/guide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(guideRequestBody(exhibitId, lang, request, history)),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return outcomeFromResponse(res.status, await res.json().catch(() => null), lang);
  } catch {
    return { type: "error", kind: "unavailable" };
  }
}

/**
 * Glass sheet with the chat about `exhibit`. Positioned absolutely inside the kiosk (right side on
 * screens ≥ 768 px, a full-height bottom sheet on phones), z-[35]: above content and the top bar,
 * below the HUD. The thread survives close/open and resets when the exhibit or language changes.
 */
export function ChatSheet({
  exhibit,
  lang,
  open,
  canType,
  onClose,
}: {
  exhibit: Exhibit;
  lang: Lang;
  open: boolean;
  canType: boolean;
  onClose: () => void;
}): JSX.Element {
  const key = threadKey(exhibit.id, lang);
  const [raw, dispatch] = useReducer(threadReducer, key, emptyThread);
  const thread = useMemo(() => (raw.key === key ? raw : emptyThread(key)), [raw, key]);
  const [input, setInput] = useState("");
  const inflight = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const titleId = useId();
  const name = textFor(exhibit, lang)?.text.name ?? "";

  const send = useCallback(
    (request: ChatRequest, history: GuideTurn[]) => {
      inflight.current = key;
      void askApi(exhibit.id, lang, request, history).then((outcome) => {
        if (inflight.current === key) inflight.current = null;
        dispatch({ ...outcome, key });
      });
    },
    [exhibit.id, lang, key],
  );

  const busy = thread.pending !== null;
  const blocked = isBlocked(thread);
  // The ref also covers a double tap that lands before React re-renders with `pending`.
  const waiting = () => busy || inflight.current === key;

  const ask = (request: ChatRequest, text: string) => {
    if (waiting() || blocked || !text.trim()) return;
    const history = historyFor(thread.messages);
    dispatch({ type: "ask", key, request, text });
    send(request, history);
  };

  const askChip = (chip: ChipId) =>
    ask(chip === "story" ? { mode: "story", chip } : { mode: "ask", question: CHIP_TEXT[chip][lang], chip }, CHIP_TEXT[chip][lang]);

  const retry = () => {
    if (!canRetry(thread) || !thread.lastRequest || waiting()) return;
    const history = historyFor(thread.messages);
    dispatch({ type: "retry", key });
    send(thread.lastRequest, history);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const question = input.trim().slice(0, MAX_QUESTION_CHARS);
    if (!question || waiting() || blocked) return;
    setInput("");
    ask({ mode: "ask", question, chip: null }, question);
  };

  useEffect(() => {
    const el = scroller.current;
    if (open && el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [open, thread.messages.length, thread.pending]);

  const chips = busy || blocked ? [] : remainingChips(thread.messages);
  const showRetry = canRetry(thread);
  const hidden = phone ? { x: 0, y: "105%" } : { x: "calc(100% + 3rem)", y: 0 };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.section
            key="kiosk-chat"
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            initial={hidden}
            animate={{ x: 0, y: 0 }}
            exit={hidden}
            transition={SPRING}
            className={`${GLASS_DARK} absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] bottom-0 z-[35] flex flex-col overflow-hidden rounded-t-[2rem] text-white md:inset-x-auto md:top-[6.5rem] md:right-6 md:bottom-6 md:w-[min(40rem,46vw)] md:rounded-[2rem]`}
          >
            <header className="flex items-start gap-4 px-6 pt-5 pb-3 md:px-7 md:pt-6">
              <div className="min-w-0 flex-1 pt-1">
                <p className={`text-xs font-semibold tracking-[0.2em] uppercase ${GOLD}`}>{S.label[lang]}</p>
                <h2 id={titleId} className="mt-1.5 line-clamp-2 font-serif text-[clamp(1.5rem,2vw,2.1rem)] leading-tight font-semibold">
                  {name}
                </h2>
              </div>
              <button
                {...DWELL}
                type="button"
                onClick={onClose}
                aria-label={S.close[lang]}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/15"
              >
                <X className="h-7 w-7" strokeWidth={2} aria-hidden />
              </button>
            </header>

            <div ref={scroller} className={`${NO_SCROLLBAR} flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-4 md:px-6`} aria-live="polite">
              <p className="flex items-start gap-2.5 rounded-2xl bg-white/[0.06] px-4 py-3 text-sm leading-snug text-white/70">
                <ShieldCheck className={`mt-px h-4.5 w-4.5 shrink-0 ${GOLD}`} aria-hidden />
                {canType ? S.noteTouch[lang] : S.noteGesture[lang]}
              </p>
              {thread.messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={SPRING_SNAPPY}
                  className={m.role === "visitor" ? "flex justify-end" : "flex justify-start"}
                >
                  <MessageView message={m} lang={lang} />
                </motion.div>
              ))}
              <AnimatePresence>{thread.pending && <TypingIndicator key="typing" lang={lang} />}</AnimatePresence>
            </div>

            <footer className="border-t border-white/10 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-6">
              <AnimatePresence mode="popLayout">
                {(showRetry || chips.length > 0) && (
                  <motion.div
                    key="chips"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    className="flex flex-wrap gap-3"
                  >
                    {showRetry && (
                      <Chip onClick={retry} icon={<RotateCw className="h-5 w-5" aria-hidden />} accent>
                        {S.retry[lang]}
                      </Chip>
                    )}
                    {chips.map((chip) => (
                      <Chip
                        key={chip}
                        onClick={() => askChip(chip)}
                        accent={chip === "story" && !showRetry}
                        icon={chip === "story" ? <BookOpen className="h-5 w-5" aria-hidden /> : undefined}
                      >
                        {CHIP_TEXT[chip][lang]}
                      </Chip>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
              {canType && !blocked && (
                <form onSubmit={submit} className={`flex items-center gap-3 ${showRetry || chips.length > 0 ? "mt-4" : ""}`}>
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    maxLength={MAX_QUESTION_CHARS}
                    disabled={busy}
                    enterKeyHint="send"
                    placeholder={S.placeholder[lang]}
                    aria-label={S.placeholder[lang]}
                    className="h-16 min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-6 text-lg text-white backdrop-blur-xl transition-colors outline-none placeholder:text-white/45 focus:border-[#e9c77a]/70 disabled:opacity-50"
                  />
                  <button
                    {...DWELL}
                    type="submit"
                    disabled={busy || !input.trim()}
                    aria-label={S.send[lang]}
                    className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white text-lapis-deep shadow-lg transition-opacity disabled:opacity-35"
                  >
                    <ArrowUp className="h-7 w-7" strokeWidth={2.4} aria-hidden />
                  </button>
                </form>
              )}
            </footer>
          </motion.section>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

function Chip({ children, onClick, icon, accent = false }: { children: string; onClick: () => void; icon?: JSX.Element; accent?: boolean }) {
  // Entrance motion lives on the wrapper: the kiosk scales the hovered button itself.
  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING_SNAPPY}>
      <button
        {...DWELL}
        type="button"
        onClick={onClick}
        className={`flex min-h-16 items-center gap-2.5 rounded-full px-6 text-left text-[clamp(1rem,1.05vw,1.2rem)] font-medium transition-colors ${
          accent ? "bg-[#e9c77a] text-[#1f1707] shadow-[0_8px_24px_rgba(233,199,122,0.25)]" : "border border-white/15 bg-white/10 text-white hover:bg-white/15"
        }`}
      >
        {icon}
        {children}
      </button>
    </motion.div>
  );
}

function MessageView({ message, lang }: { message: ThreadMessage; lang: Lang }) {
  const text = "text-[clamp(1.05rem,1.15vw,1.3rem)] leading-relaxed";
  switch (message.role) {
    case "visitor":
      return <p className={`max-w-[85%] rounded-[1.5rem] rounded-br-md bg-white px-5 py-3 font-medium text-lapis-deep shadow-md ${text}`}>{message.text}</p>;
    case "guide":
      return <GuideBubble claims={message.claims} lang={lang} />;
    case "refusal":
      return <CalmNote>{message.text}</CalmNote>;
    case "error":
      return <CalmNote>{message.kind === "not_configured" ? S.notConfigured[lang] : GUIDE_UNAVAILABLE[lang]}</CalmNote>;
  }
}

/** The museum being honest (or the guide being unavailable): quiet, never alarming. */
function CalmNote({ children }: { children: string }) {
  return (
    <p className="flex max-w-[92%] items-start gap-3 rounded-[1.5rem] rounded-bl-md border border-white/10 bg-white/[0.05] px-5 py-4 text-[clamp(1rem,1.05vw,1.2rem)] leading-relaxed text-white/75">
      <Info className="mt-1 h-5 w-5 shrink-0 text-white/55" aria-hidden />
      {children}
    </p>
  );
}

/** Each sentence is a button; one quote open at a time (progressive disclosure). */
function GuideBubble({ claims, lang }: { claims: GuideClaim[]; lang: Lang }) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  const baseId = useId();
  return (
    <div className="max-w-[94%] rounded-[1.5rem] rounded-bl-md border border-white/10 bg-white/10 p-1.5">
      {claims.map((claim, i) => {
        const expanded = openAt === i;
        const panelId = `${baseId}-q${i}`;
        return (
          <div key={i}>
            <button
              {...DWELL}
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpenAt(expanded ? null : i)}
              className={`flex min-h-16 w-full items-start gap-3 rounded-[1.15rem] px-4 py-3 text-left font-serif text-[clamp(1.1rem,1.2vw,1.35rem)] leading-relaxed transition-colors ${
                expanded ? "bg-white/10" : "hover:bg-white/[0.06]"
              }`}
            >
              <span className="flex-1">{claim.text}</span>
              <Quote className={`mt-1.5 h-4 w-4 shrink-0 transition-opacity ${GOLD} ${expanded ? "opacity-100" : "opacity-50"}`} aria-hidden />
            </button>
            <AnimatePresence initial={false}>
              {expanded && <QuoteReveal id={panelId} quote={claim.quote} lang={lang} />}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

function QuoteReveal({ id, quote, lang }: { id: string; quote: string; lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <motion.div
      ref={ref}
      id={id}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      onAnimationComplete={() => ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })}
      className="overflow-hidden"
    >
      <figure className="mx-3 mt-1 mb-3 rounded-2xl border border-[#e9c77a]/35 bg-black/30 px-4 py-3">
        <figcaption className={`flex items-center gap-1.5 text-[0.7rem] font-semibold tracking-[0.16em] uppercase ${GOLD}`}>
          <Quote className="h-3.5 w-3.5" aria-hidden />
          {S.fromText[lang]}
        </figcaption>
        <blockquote className="mt-1.5 font-serif text-[clamp(1rem,1.05vw,1.15rem)] leading-relaxed text-white/85 italic">«{quote}»</blockquote>
      </figure>
    </motion.div>
  );
}

function TypingIndicator({ lang }: { lang: Lang }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={SPRING_SNAPPY}
      role="status"
      className="flex items-center gap-3"
    >
      <span className="flex items-center gap-1.5 rounded-[1.5rem] rounded-bl-md border border-white/10 bg-white/10 px-5 py-4" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.i
            key={i}
            className="block h-2.5 w-2.5 rounded-full bg-[#e9c77a]"
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
            transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.16, ease: "easeInOut" }}
          />
        ))}
      </span>
      <span className="text-sm text-white/55">{S.typing[lang]}</span>
    </motion.div>
  );
}

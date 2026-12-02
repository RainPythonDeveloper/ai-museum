"use client";
import { useState } from "react";
import type { QuizQuestion } from "@/lib/quiz/quiz";

export interface QuizLabels {
  title: string;
  lead: string;
  start: string;
  loading: string;
  correct: string;
  wrong: string;
  source: string;
  next: string;
  finish: string;
  score: string;
  retry: string;
  error: string;
  questionOf: string;
}

type State =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | {
      phase: "play";
      questions: QuizQuestion[];
      lang: string;
      index: number;
      picked: number | null;
      score: number;
    }
  | { phase: "done"; questions: QuizQuestion[]; lang: string; score: number };

/**
 * "Quiz yourself" card at the end of the story tab. Questions come from /api/quiz (generated only
 * from the museum text, every answer backed by a verbatim quote) and are fetched on tap, so opening
 * a card never calls the model.
 */
export function ExhibitQuiz({
  exhibitId,
  lang,
  labels,
}: {
  exhibitId: string;
  lang: string;
  labels: QuizLabels;
}) {
  const [state, setState] = useState<State>({ phase: "idle" });

  async function load() {
    setState({ phase: "loading" });
    try {
      const res = await fetch(
        `/api/quiz?exhibit=${encodeURIComponent(exhibitId)}&lang=${encodeURIComponent(lang)}`,
      );
      const body = (await res.json()) as {
        lang?: string;
        questions?: QuizQuestion[];
        error?: { message: string; missingEnv?: string };
      };
      if (!res.ok || !body.questions?.length) {
        const detail = body.error?.missingEnv
          ? ` (${body.error.missingEnv})`
          : "";
        setState({ phase: "error", message: `${labels.error}${detail}` });
        return;
      }
      setState({
        phase: "play",
        questions: body.questions,
        lang: body.lang ?? lang,
        index: 0,
        picked: null,
        score: 0,
      });
    } catch {
      setState({ phase: "error", message: labels.error });
    }
  }

  return (
    <section
      aria-labelledby="quiz-title"
      className="mt-8 rounded-3xl bg-white/[0.07] p-5 ring-1 ring-white/12 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e9c77a] text-lg font-semibold text-[#1f1707]"
        >
          ?
        </span>
        <div>
          <h2 id="quiz-title" className="text-lg font-semibold text-ink">
            {labels.title}
          </h2>
          {(state.phase === "idle" ||
            state.phase === "loading" ||
            state.phase === "error") && (
            <p className="text-sm text-ink-soft">{labels.lead}</p>
          )}
        </div>
      </div>

      {state.phase === "idle" && (
        <button
          type="button"
          onClick={load}
          className="mt-4 min-h-11 w-full rounded-full bg-[#e9c77a] px-5 font-semibold text-[#1f1707] transition hover:brightness-105"
        >
          {labels.start}
        </button>
      )}

      {state.phase === "loading" && (
        <p role="status" className="mt-4 animate-pulse text-sm text-ink-soft">
          {labels.loading}
        </p>
      )}

      {state.phase === "error" && (
        <div className="mt-4 space-y-3">
          <p role="alert" className="text-sm text-ink">
            {state.message}
          </p>
          <button
            type="button"
            onClick={load}
            className="min-h-11 rounded-full border border-sand-2 px-5 text-sm font-semibold text-ink"
          >
            {labels.retry}
          </button>
        </div>
      )}

      {state.phase === "play" && (
        <QuestionView state={state} labels={labels} setState={setState} />
      )}

      {state.phase === "done" && (
        <div className="mt-4 text-center">
          <p className="text-sm text-ink-soft">{labels.score}</p>
          <p
            className="mt-1 text-4xl font-semibold text-ink"
            aria-live="polite"
          >
            {state.score} / {state.questions.length}
          </p>
          <button
            type="button"
            onClick={() =>
              setState({
                phase: "play",
                questions: state.questions,
                lang: state.lang,
                index: 0,
                picked: null,
                score: 0,
              })
            }
            className="mt-4 min-h-11 rounded-full bg-[#e9c77a] px-6 font-semibold text-[#1f1707] transition hover:brightness-105"
          >
            {labels.retry}
          </button>
        </div>
      )}
    </section>
  );
}

function QuestionView({
  state,
  labels,
  setState,
}: {
  state: Extract<State, { phase: "play" }>;
  labels: QuizLabels;
  setState: (s: State) => void;
}) {
  const q = state.questions[state.index];
  const answered = state.picked !== null;
  const isLast = state.index === state.questions.length - 1;

  const pick = (i: number) => {
    if (answered) return;
    setState({
      ...state,
      picked: i,
      score: state.score + (i === q.correctIndex ? 1 : 0),
    });
  };
  const advance = () =>
    isLast
      ? setState({
          phase: "done",
          questions: state.questions,
          lang: state.lang,
          score: state.score,
        })
      : setState({ ...state, index: state.index + 1, picked: null });

  return (
    <div className="mt-4" lang={state.lang}>
      <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
        {labels.questionOf} {state.index + 1} / {state.questions.length}
      </p>
      <p className="mt-1 text-[17px] font-semibold text-ink">{q.question}</p>
      <ul className="mt-3 space-y-2">
        {q.options.map((option, i) => {
          const isCorrect = i === q.correctIndex;
          const isPicked = i === state.picked;
          const tone = !answered
            ? "border-white/15 bg-white/[0.06] hover:border-[#e9c77a]"
            : isCorrect
              ? "border-emerald-400 bg-emerald-400/15"
              : isPicked
                ? "border-red-400 bg-red-400/15"
                : "border-white/10 bg-white/[0.04] opacity-60";
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => pick(i)}
                disabled={answered}
                aria-pressed={isPicked}
                className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left text-[15px] text-ink transition ${tone}`}
              >
                <span
                  aria-hidden
                  className="w-5 shrink-0 font-semibold text-ink-soft"
                >
                  {answered && isCorrect
                    ? "✓"
                    : answered && isPicked
                      ? "✗"
                      : String.fromCharCode(65 + i)}
                </span>
                <span>{option}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {answered && (
        <div className="mt-4 space-y-3" aria-live="polite">
          <p
            className={`font-semibold ${state.picked === q.correctIndex ? "text-emerald-300" : "text-red-300"}`}
          >
            {state.picked === q.correctIndex
              ? labels.correct
              : `${labels.wrong} ${q.options[q.correctIndex]}`}
          </p>
          <blockquote className="rounded-2xl bg-black/25 px-4 py-3 text-sm text-ink ring-1 ring-white/10">
            <span className="mb-1 block text-xs font-semibold tracking-wide text-ink-soft uppercase">
              {labels.source}
            </span>
            «{q.quote}»
          </blockquote>
          <button
            type="button"
            onClick={advance}
            className="min-h-11 w-full rounded-full bg-[#e9c77a] px-5 font-semibold text-[#1f1707] transition hover:brightness-105"
          >
            {isLast ? labels.finish : labels.next}
          </button>
        </div>
      )}
    </div>
  );
}

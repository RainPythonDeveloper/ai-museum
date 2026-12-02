"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n/locales";
import { pl } from "@/lib/passport/labels";
import { progressOf, type PassportState } from "@/lib/passport/state";
import { Seal } from "./Seal";
import { recordVisit } from "./passport-store";

const SHOW_AFTER_MS = 700; // let the card settle first, then press the seal
const VISIBLE_MS = 6500;
const LEAVE_MS = 320;

interface Fresh {
  n: number;
  total: number;
}

/**
 * Mounted on the exhibit card. The first visit stamps the passport and shows a short toast with the
 * seal being pressed; a repeat visit shows nothing.
 */
export function PassportStamp({
  exhibitId,
  total,
  name,
  lang,
  ids,
}: {
  exhibitId: string;
  /** Number of published exhibits; derived from `ids` when those are given. */
  total?: number;
  name: string;
  lang: Lang;
  /** Published ids in list order: stamps of unpublished exhibits are then not counted. */
  ids?: readonly string[];
}) {
  // Refs survive React's dev double-invoke of effects, so the stamp is recorded exactly once per id.
  const result = useRef<{ id: string; fresh: Fresh | null; shown: boolean } | null>(null);
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (result.current?.id !== exhibitId) {
      const { added, state } = recordVisit(exhibitId);
      result.current = { id: exhibitId, fresh: added ? countOf(state, ids, total) : null, shown: false };
    }
    const entry = result.current;
    const f = entry.fresh;
    if (!f || entry.shown) return;
    const timer = setTimeout(() => {
      entry.shown = true;
      setLeaving(false);
      setFresh(f);
    }, SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [exhibitId, ids, total]);

  useEffect(() => {
    if (!fresh) return;
    const leave = setTimeout(() => setLeaving(true), VISIBLE_MS);
    return () => clearTimeout(leave);
  }, [fresh]);

  useEffect(() => {
    if (!leaving) return;
    const gone = setTimeout(() => setFresh(null), LEAVE_MS);
    return () => clearTimeout(gone);
  }, [leaving]);

  return (
    <div className="pp-toast-region" role="status" aria-live="polite">
      {fresh && (
        <div className="pp-toast" data-leaving={leaving}>
          <div className="pp-toast__seal">
            <span className="pp-toast__spread" aria-hidden />
            <Seal id={exhibitId} inked className="pp-toast__press" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="pp-toast__eyebrow">
              {pl("brand", lang)} · {pl("toastCount", lang, { n: fresh.n, total: fresh.total })}
            </p>
            <p className="pp-toast__title">{pl("toastTitle", lang)}</p>
            <p className="pp-toast__name">{name}</p>
            <Link href={`/?lang=${lang}`} className="pp-toast__link">
              {pl("openPassport", lang)}
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
          <button type="button" className="pp-toast__close" onClick={() => setLeaving(true)} aria-label={pl("close", lang)}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

function countOf(state: PassportState, ids: readonly string[] | undefined, total = 0): Fresh {
  if (ids && ids.length) {
    const p = progressOf(state, ids);
    return { n: p.collected, total: p.total };
  }
  const n = Object.keys(state.stamps).length;
  return { n: total ? Math.min(n, total) : n, total: Math.max(total, n) };
}

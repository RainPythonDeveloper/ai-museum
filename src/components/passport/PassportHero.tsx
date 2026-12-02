"use client";
import Link from "next/link";
import { useMemo } from "react";
import type { Lang } from "@/lib/i18n/locales";
import { constellationLayout } from "@/lib/passport/constellation";
import { pl } from "@/lib/passport/labels";
import { hasStamp, isComplete, nextUncollected, progressOf } from "@/lib/passport/state";
import { Seal } from "./Seal";
import { usePassport } from "./passport-store";

export interface PassportItem {
  id: string;
  name: string;
  /** Language of `name` (may be a fallback language). */
  nameLang: Lang;
  href: string;
}

/**
 * Home hero: the open passport page with the seal slots on an abstract path (list order, even
 * spacing: no map, because we have no real positions). Server-rendered empty, then hydrated from
 * localStorage; every text that depends on progress is stacked in a fixed-size cell, so nothing jumps.
 */
export function PassportHero({ items, lang }: { items: PassportItem[]; lang: Lang }) {
  const { ready, state } = usePassport();
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const layout = useMemo(() => constellationLayout(items.length, 5), [items.length]);
  const progress = progressOf(state, ids);
  const done = isComplete(progress);
  const started = ready && progress.collected > 0;
  const nextId = nextUncollected(state, ids);
  const next = items.find((i) => i.id === nextId) ?? items[0];
  const collected = (id: string) => ready && hasStamp(state, id);

  return (
    <section className="pp-hero" aria-labelledby="pp-hero-title">
      <div className="pp-hero__text">
        <div className="flex items-center justify-between gap-3">
          <p className="pp-brand">
            {pl("brand", lang)} <span className="pp-brand__gloss">· {pl("brandGloss", lang)}</span>
          </p>
          <p className="pp-count" data-ready={ready} aria-label={pl("progressAria", lang, { n: progress.collected, total: progress.total })}>
            <span className="pp-count__n">{progress.collected}</span>
            <span className="pp-count__of">/ {progress.total}</span>
          </p>
        </div>

        <h1 id="pp-hero-title" className="pp-title">{pl("heroTitle", lang)}</h1>

        <p className="pp-lead mt-3">{pl("leadEmpty", lang)}</p>
      </div>

      <div className="pp-hero__map">
        <div className="pp-constellation" style={{ aspectRatio: `${layout.width} / ${layout.height}` }}>
          <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="pp-constellation__path" aria-hidden focusable="false">
            {layout.segments.map((d, i) => (
              <path key={i} d={d} className="pp-trail" data-walked={collected(ids[i]) && collected(ids[i + 1])} />
            ))}
          </svg>
          <ol className="pp-constellation__slots">
            {items.map((item, i) => {
              const p = layout.points[i];
              const on = collected(item.id);
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="pp-slot"
                    data-next={ready && !done && item.id === nextId}
                    style={{ left: `${(p.x / layout.width) * 100}%`, top: `${(p.y / layout.height) * 100}%` }}
                    aria-label={pl(on ? "slotCollected" : "slotEmpty", lang, { name: item.name })}
                  >
                    <Seal id={item.id} inked={on} className="pp-slot__seal" />
                    <span className="pp-slot__no" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="pp-meter" aria-hidden>
          <span style={{ transform: `scaleX(${progress.total ? progress.collected / progress.total : 0})` }} />
        </div>

        <div className="pp-stack mt-5">
          <Link href={next.href} className="pp-cta" data-active={!done} aria-hidden={done} tabIndex={done ? -1 : undefined}>
            <span className="min-w-0">
              <span className="pp-cta__eyebrow">{pl(started ? "continue" : "start", lang)}</span>
              <span className="pp-cta__name" lang={next.nameLang}>{next.name}</span>
            </span>
            <Arrow />
          </Link>
          <a href="#route-complete" className="pp-cta pp-cta--gold" data-active={done} aria-hidden={!done} tabIndex={done ? undefined : -1}>
            <span className="min-w-0">
              <span className="pp-cta__eyebrow">{pl("completeEyebrow", lang)}</span>
              <span className="pp-cta__name">{pl("getCard", lang)}</span>
            </span>
            <Arrow down />
          </a>
        </div>
        <p className="pp-privacy">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {pl("privacy", lang)}
        </p>
      </div>
    </section>
  );
}

function Arrow({ down = false }: { down?: boolean }) {
  return (
    <span className="pp-cta__arrow" aria-hidden>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {down ? <path d="M12 5v14M6 13l6 6 6-6" /> : <path d="M5 12h14M13 6l6 6-6 6" />}
      </svg>
    </span>
  );
}

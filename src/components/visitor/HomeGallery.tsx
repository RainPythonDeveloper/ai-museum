"use client";
// The visitor home's collection: the kiosk's 3D cover flow (components/kiosk/Gallery, unchanged) driven by a
// small local index instead of the kiosk reducer. Drag/swipe and wheel come from Gallery itself; arrows and
// the keyboard step through it; "open" navigates to the card. The hand pointer drags it via gesture-bus.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Exhibit } from "@/lib/exhibits/types";
import type { KioskAction } from "@/lib/gestures/kiosk-state";
import type { Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/dictionary";
import { textFor } from "@/lib/exhibits/view";
import { Gallery, type GalleryHandle } from "@/components/kiosk/Gallery";
import { DRAG_ATTR, registerDragger } from "@/components/visitor/gesture-bus";

export function HomeGallery({ exhibits, lang, startIndex = 0 }: { exhibits: Exhibit[]; lang: Lang; startIndex?: number }) {
  const n = exhibits.length;
  const [index, setIndex] = useState(startIndex);
  const router = useRouter();
  const gallery = useRef<GalleryHandle>(null);
  const href = (i: number) => `/e/${exhibits[i]!.id}?lang=${lang}`;

  const dispatch = useCallback(
    (a: KioskAction) => {
      if (n === 0) return;
      if (a.type === "next") setIndex((i) => (i + 1) % n);
      else if (a.type === "prev") setIndex((i) => (i - 1 + n) % n);
      else if (a.type === "goto") setIndex(a.index);
      else if (a.type === "open") router.push(`/e/${exhibits[a.index ?? index]!.id}?lang=${lang}`);
    },
    [n, router, exhibits, index, lang],
  );

  useEffect(() => {
    const h = gallery.current;
    if (!h) return;
    return registerDragger(h);
  }, []);

  useEffect(() => {
    exhibits.slice(0, 3).forEach((e) => router.prefetch(`/e/${e.id}?lang=${lang}`));
  }, [exhibits, router, lang]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") dispatch({ type: "next" });
    else if (e.key === "ArrowLeft") dispatch({ type: "prev" });
    else return;
    e.preventDefault();
  };

  if (n === 0) return null;
  const name = textFor(exhibits[index]!, lang)?.text.name ?? exhibits[index]!.id;

  return (
    <div className="absolute inset-0" {...{ [DRAG_ATTR]: "" }} onKeyDown={onKeyDown}>
      <Gallery ref={gallery} exhibits={exhibits} lang={lang} index={index} dispatch={dispatch} />
      {/* Phones: a counter instead of the gallery's page dots (hidden there, see .kl-stage in globals.css) */}
      <p className="absolute inset-x-0 bottom-[calc(max(1.75rem,env(safe-area-inset-bottom))+4.25rem)] z-10 text-center text-sm font-semibold text-white/75 tabular-nums sm:hidden" aria-hidden>
        {index + 1} / {n}
      </p>
      <div className="absolute inset-x-0 bottom-[max(1.75rem,env(safe-area-inset-bottom))] z-10 flex items-center justify-center gap-3 px-4">
        <button type="button" onClick={() => dispatch({ type: "prev" })} aria-label={t("prevExhibit", lang)} className="kl-icon-btn kl-icon-btn--lg">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <a href={href(index)} className="kl-btn kl-btn--accent max-w-[min(22rem,62vw)]" aria-label={`${t("openCard", lang)}: ${name}`}>
          <span className="truncate">{t("openCard", lang)}</span>
        </a>
        <button type="button" onClick={() => dispatch({ type: "next" })} aria-label={t("nextExhibit", lang)} className="kl-icon-btn kl-icon-btn--lg">
          <ChevronRight className="h-6 w-6" aria-hidden />
        </button>
      </div>
    </div>
  );
}

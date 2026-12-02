"use client";
import { useEffect, useMemo, useState } from "react";
import type { Lang } from "@/lib/i18n/locales";
import { formatDay, pl } from "@/lib/passport/labels";
import { completedAt as completedAtOf } from "@/lib/passport/state";
import { keepsakeFileName, renderKeepsake } from "./keepsake-card";
import { Seal } from "./Seal";
import { usePassport } from "./passport-store";

interface Card {
  key: string;
  blob: Blob;
  url: string;
}

/** Shown on the home page once every published exhibit is stamped: a keepsake PNG to share or save. */
export function RouteComplete({ items, lang }: { items: { id: string; name: string }[]; lang: Lang }) {
  const { ready, state } = usePassport();
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const doneAt = ready ? completedAtOf(state, ids) : null;
  const cardKey = doneAt ? `${lang}|${doneAt}|${ids.join()}` : null;
  const [card, setCard] = useState<Card | null>(null);
  const [failed, setFailed] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);

  useEffect(() => {
    if (!cardKey || !doneAt) return;
    let cancelled = false;
    let url: string | null = null;
    renderKeepsake({ items, lang, completedAt: doneAt })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        const file = new File([blob], keepsakeFileName(lang), { type: "image/png" });
        setCanShareFiles(typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));
        setCard({ key: cardKey, blob, url });
      })
      .catch((err) => {
        console.error("Keepsake card failed", err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [cardKey, doneAt, items, lang]);

  if (!doneAt) return null;
  const current = card?.key === cardKey ? card : null;
  const date = formatDay(doneAt, lang);

  const save = () => {
    if (!current) return;
    const a = document.createElement("a");
    a.href = current.url;
    a.download = keepsakeFileName(lang);
    document.body.append(a);
    a.click();
    a.remove();
  };
  const share = async () => {
    if (!current) return;
    const file = new File([current.blob], keepsakeFileName(lang), { type: "image/png" });
    try {
      await navigator.share({ files: [file], title: pl("brand", lang), text: pl("shareText", lang) });
    } catch (err) {
      if ((err as DOMException)?.name !== "AbortError") save();
    }
  };

  return (
    <section id="route-complete" className="pp-complete" aria-labelledby="pp-complete-title">
      <div className="pp-complete__body">
        <p className="pp-complete__eyebrow">{pl("completeEyebrow", lang)}</p>
        <h2 id="pp-complete-title" className="pp-complete__title">{pl("completeTitle", lang)}</h2>
        <p className="pp-complete__text">{pl("completeBody", lang)}</p>
        <p className="pp-complete__date">
          {pl("completedOn", lang)} · <time dateTime={doneAt}>{date}</time>
        </p>
        <ul className="pp-complete__seals" aria-hidden>
          {ids.map((id) => (
            <li key={id}>
              <Seal id={id} inked className="h-full w-full" />
            </li>
          ))}
        </ul>
        <div className="pp-complete__actions">
          {canShareFiles && (
            <button type="button" className="pp-btn pp-btn--gold" onClick={share} disabled={!current}>
              <ShareIcon /> {pl("share", lang)}
            </button>
          )}
          <button type="button" className={`pp-btn ${canShareFiles ? "pp-btn--ghost" : "pp-btn--gold"}`} onClick={save} disabled={!current}>
            <DownloadIcon /> {current || failed ? pl("download", lang) : pl("preparing", lang)}
          </button>
        </div>
      </div>
      <div className="pp-complete__preview" aria-hidden={!current}>
        {current && (
          // eslint-disable-next-line @next/next/no-img-element -- a blob: URL generated in the browser
          <img src={current.url} alt={pl("cardAlt", lang)} width={1080} height={1920} />
        )}
      </div>
    </section>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
    </svg>
  );
}

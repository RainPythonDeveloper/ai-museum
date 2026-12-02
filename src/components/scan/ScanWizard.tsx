"use client";
/**
 * "Exhibit in 60 seconds" (brief 3.1, PLAN 4.1): photo → inventory card → review → translation → publish.
 * One step per screen, mobile-first. AI output is either verified against the card (fields) or shown
 * as a suggestion the curator must accept; translations are labelled until ticked "проверено".
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isLang, type Lang } from "@/lib/i18n/locales";
import { CARD_FIELDS } from "@/lib/scan/extraction";
import type { PhotoSuggestions } from "@/lib/scan/suggest";
import type { SourceText, TranslatedText } from "@/lib/scan/translate";
import { CardStep, type CardResult } from "@/components/scan/CardStep";
import { PhotoStep, type PhotoResult } from "@/components/scan/PhotoStep";
import { composedDescription, emptyFields, ReviewStep, type ReviewState } from "@/components/scan/ReviewStep";
import { TranslateStep, type ReviewedTranslation } from "@/components/scan/TranslateStep";
import { ApiErrorNotice, callApi, Notice, primaryButton, type ApiError } from "@/components/scan/ui";

const STEPS = ["Фото", "Карточка", "Проверка", "Перевод", "Публикация"] as const;
const TITLES = [
  "Сфотографируйте экспонат",
  "Сфотографируйте инвентарную карточку",
  "Проверьте поля",
  "Проверьте перевод",
  "Опубликуйте",
];

function useElapsed(since: number | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);
  if (since === null) return null;
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function ScanWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const elapsed = useElapsed(startedAt);

  const [photo, setPhoto] = useState<PhotoResult | null>(null);
  const [card, setCard] = useState<CardResult | null>(null);
  const [review, setReview] = useState<ReviewState>({ lang: "ru", fields: emptyFields(), acceptedObjectType: false, acceptedTags: [] });
  const [prefilledFrom, setPrefilledFrom] = useState<CardResult["extraction"]>(null);

  const [suggestions, setSuggestions] = useState<PhotoSuggestions | null>(null);
  const [suggestionsFor, setSuggestionsFor] = useState<string | null>(null);
  const [suggestionsBusy, setSuggestionsBusy] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<ApiError | null>(null);

  const [translations, setTranslations] = useState<ReviewedTranslation[]>([]);
  const [translatedFor, setTranslatedFor] = useState<string | null>(null);
  const [translateBusy, setTranslateBusy] = useState(false);
  const [translateError, setTranslateError] = useState<ApiError | null>(null);

  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState<ApiError | null>(null);

  const source: SourceText = {
    lang: review.lang,
    name: review.fields.name.trim(),
    description: composedDescription(review, suggestions),
    era: review.fields.era.trim() || null,
  };
  const sourceKey = JSON.stringify(source);

  function go(next: number) {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toReview() {
    // Prefill once per extraction, so going back and forth keeps the curator's edits.
    const extraction = card?.extraction ?? null;
    if (extraction && extraction !== prefilledFrom) {
      const fields = emptyFields();
      for (const f of CARD_FIELDS) fields[f] = extraction.fields[f]?.value ?? "";
      const lang = isLang(extraction.language) ? extraction.language : review.lang;
      setReview({ lang, fields, acceptedObjectType: false, acceptedTags: [] });
      setPrefilledFrom(extraction);
      loadSuggestions(lang);
    } else {
      loadSuggestions(review.lang);
    }
    go(2);
  }

  /** AI suggestions from the photo, once per photo + language (the answer is in the card's language). */
  function loadSuggestions(lang: Lang) {
    if (!photo) return;
    const key = `${photo.url}|${lang}`;
    if (suggestionsFor === key) return;
    setSuggestionsFor(key);
    setSuggestions(null);
    setSuggestionsError(null);
    setSuggestionsBusy(true);
    const form = new FormData();
    form.set("image", photo.file);
    form.set("lang", lang);
    void callApi<PhotoSuggestions>("/api/scan/suggest", { method: "POST", body: form }).then((res) => {
      if (res.ok) setSuggestions(res.data);
      else setSuggestionsError(res.error);
      setSuggestionsBusy(false);
    });
  }

  async function translate() {
    setTranslatedFor(sourceKey);
    setTranslateBusy(true);
    setTranslateError(null);
    const res = await callApi<{ translations: TranslatedText[] }>("/api/scan/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: sourceKey,
    });
    if (res.ok) setTranslations(res.data.translations.map((t) => ({ ...t, verified: false })));
    else {
      setTranslations([]);
      setTranslateError(res.error);
    }
    setTranslateBusy(false);
  }

  function toTranslate() {
    go(3);
    if (translatedFor !== sourceKey) void translate();
  }

  async function publish() {
    if (!photo) return;
    setPublishBusy(true);
    setPublishError(null);
    const form = new FormData();
    form.set("photo", photo.file);
    if (card?.cleaned) form.set("card", card.cleaned, "card.png");
    form.set("lang", source.lang);
    form.set("name", source.name);
    form.set("description", source.description);
    form.set("era", source.era ?? "");
    form.set("inventoryNo", review.fields.inventoryNo.trim());
    form.set("translations", JSON.stringify(translations));
    const res = await callApi<{ id: string }>("/api/scan/publish", { method: "POST", body: form });
    if (res.ok) {
      router.push(`/admin/${res.data.id}?created=1`);
      return; // keep the button disabled while navigating
    }
    setPublishError(res.error);
    setPublishBusy(false);
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <ol className="flex gap-1.5" aria-label="Шаги">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1" aria-current={i === step ? "step" : undefined}>
            <div className={`h-1.5 rounded-full ${i < step ? "bg-turquoise" : i === step ? "bg-lapis" : "bg-sand-2"}`} />
            <span className={`mt-1 block text-center text-[11px] ${i === step ? "font-semibold text-lapis" : "text-ink-soft"}`}>{label}</span>
          </li>
        ))}
      </ol>

      <div className="mt-5 mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-ink-soft">
            Шаг {step + 1} из {STEPS.length}
          </p>
          <h1 className="font-serif text-2xl font-semibold">{TITLES[step]}</h1>
        </div>
        {elapsed && (
          <span className="shrink-0 rounded-full bg-white px-3 py-1 font-mono text-sm text-ink-soft shadow-sm" title="Время оцифровки">
            ⏱ {elapsed}
          </span>
        )}
      </div>

      {step > 0 && (
        <button className="mb-4 text-sm text-ink-soft hover:text-ink" onClick={() => go(step - 1)}>
          ← Назад
        </button>
      )}

      {step === 0 && (
        <PhotoStep
          value={photo}
          onChange={(v) => {
            setPhoto(v);
            if (v && startedAt === null) setStartedAt(Date.now());
          }}
          onNext={() => go(1)}
        />
      )}
      {step === 1 && <CardStep value={card} onChange={setCard} onNext={toReview} />}
      {step === 2 && (
        <ReviewStep
          value={review}
          onChange={(v) => {
            setReview(v);
            if (v.lang !== review.lang) loadSuggestions(v.lang);
          }}
          extraction={card?.extraction ?? null}
          suggestions={suggestions}
          suggestionsBusy={suggestionsBusy}
          suggestionsError={suggestionsError}
          onNext={toTranslate}
        />
      )}
      {step === 3 && (
        <TranslateStep
          source={source}
          value={translations}
          onChange={setTranslations}
          busy={translateBusy}
          error={translateError}
          onRetry={() => void translate()}
          onNext={() => go(4)}
        />
      )}
      {step === 4 && photo && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt="" className="aspect-[4/3] w-full object-cover" />
            <div className="space-y-2 p-4">
              <p className="font-serif text-xl font-semibold">{source.name}</p>
              <p className="text-sm text-ink-soft">
                {[source.era, review.fields.inventoryNo.trim() && `Инв. № ${review.fields.inventoryNo.trim()}`].filter(Boolean).join(" · ") || "—"}
              </p>
              <p className="flex flex-wrap gap-1.5 text-xs">
                <span className="rounded bg-turquoise-soft px-1.5 font-semibold uppercase text-turquoise">{source.lang} · куратор</span>
                {translations.map((t) => (
                  <span key={t.lang} className={`rounded px-1.5 font-semibold uppercase ${t.verified ? "bg-turquoise-soft text-turquoise" : "bg-gold-soft text-gold"}`}>
                    {t.lang} · {t.verified ? "проверено" : "машинный перевод"}
                  </span>
                ))}
              </p>
            </div>
          </div>
          {photo.duplicates.length > 0 && (
            <Notice tone="warn">Напоминание: фото похоже на «{photo.duplicates[0].name}». Убедитесь, что это не дубликат.</Notice>
          )}
          {photo.quality && !photo.quality.ok && <Notice tone="warn">Фото не прошло проверку качества, куратор оставил его вручную.</Notice>}
          {publishError && <ApiErrorNotice error={publishError} />}
          <button className={primaryButton} disabled={publishBusy} onClick={() => void publish()}>
            {publishBusy ? "Публикуем…" : "Опубликовать и создать QR"}
          </button>
          <p className="text-center text-xs text-ink-soft">После публикации откроется QR-этикетка для печати.</p>
        </div>
      )}
    </div>
  );
}

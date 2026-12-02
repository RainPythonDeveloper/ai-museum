"use client";
import type { Lang } from "@/lib/i18n/locales";
import type { SourceText, TranslatedText } from "@/lib/scan/translate";
import { ApiErrorNotice, inputClass, primaryButton, secondaryButton, Spinner, type ApiError } from "@/components/scan/ui";

const LANG_NAME: Record<Lang, string> = { kk: "Қазақша", ru: "Русский", en: "English" };

export type ReviewedTranslation = TranslatedText & { verified: boolean };

export function TranslateStep({
  source,
  value,
  onChange,
  busy,
  error,
  onRetry,
  onNext,
}: {
  source: SourceText;
  value: ReviewedTranslation[];
  onChange: (v: ReviewedTranslation[]) => void;
  busy: boolean;
  error: ApiError | null;
  onRetry: () => void;
  onNext: () => void;
}) {
  const update = (lang: Lang, patch: Partial<ReviewedTranslation>) =>
    onChange(value.map((t) => (t.lang === lang ? { ...t, ...patch } : t)));
  const incomplete = value.some((t) => !t.name.trim() || t.description.trim().length < 10);

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-soft">
        Исходный текст: <b>{LANG_NAME[source.lang]}</b>. Переводы сохраняются с пометкой «машинный перевод», пока вы не отметите «проверено».
      </p>

      {busy && <Spinner label="Переводим на два других языка…" />}
      {error && <ApiErrorNotice error={error} />}

      {value.map((t) => (
        <section key={t.lang} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h3 className="flex items-center justify-between gap-2 font-semibold">
            {LANG_NAME[t.lang]}
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.verified ? "bg-turquoise-soft text-turquoise" : "bg-gold-soft text-gold"}`}
            >
              {t.verified ? "проверено куратором" : "машинный перевод"}
            </span>
          </h3>
          <label className="block text-sm">
            Название
            <input value={t.name} onChange={(e) => update(t.lang, { name: e.target.value })} className={inputClass} />
          </label>
          {(source.era || t.era) && (
            <label className="block text-sm">
              Датировка
              <input value={t.era ?? ""} onChange={(e) => update(t.lang, { era: e.target.value || null })} className={inputClass} />
            </label>
          )}
          <label className="block text-sm">
            Описание
            <textarea rows={6} value={t.description} onChange={(e) => update(t.lang, { description: e.target.value })} className={inputClass} />
          </label>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-sand px-4 py-3 text-sm font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-turquoise" checked={t.verified} onChange={(e) => update(t.lang, { verified: e.target.checked })} />
            Проверено: перевод точный
          </label>
        </section>
      ))}

      {!busy && (
        <div className="grid gap-3">
          <button className={primaryButton} disabled={incomplete} onClick={onNext}>
            {value.length > 0 ? "Далее: публикация →" : `Публиковать только на языке «${LANG_NAME[source.lang]}» →`}
          </button>
          {error && !error.missingEnv && (
            <button className={secondaryButton} onClick={onRetry}>
              Повторить перевод
            </button>
          )}
        </div>
      )}
    </div>
  );
}

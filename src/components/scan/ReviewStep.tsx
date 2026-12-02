"use client";
import { FIELD_LIMITS } from "@/lib/exhibits/input";
import type { Lang } from "@/lib/i18n/locales";
import { composeDescription } from "@/lib/scan/compose";
import { CARD_FIELD_LABEL, type CardExtraction, type CardField } from "@/lib/scan/extraction";
import type { PhotoSuggestions } from "@/lib/scan/suggest";
import { ApiErrorNotice, inputClass, Notice, primaryButton, Spinner, type ApiError } from "@/components/scan/ui";

export interface ReviewState {
  lang: Lang;
  fields: Record<CardField, string>;
  acceptedObjectType: boolean;
  acceptedTags: string[];
}

export const emptyFields = (): Record<CardField, string> => ({
  name: "",
  era: "",
  material: "",
  dimensions: "",
  inventoryNo: "",
  description: "",
});

export function composedDescription(review: ReviewState, suggestions: PhotoSuggestions | null): string {
  return composeDescription(
    {
      description: review.fields.description,
      material: review.fields.material,
      dimensions: review.fields.dimensions,
      acceptedObjectType: review.acceptedObjectType ? (suggestions?.objectType ?? null) : null,
      acceptedTags: review.acceptedTags,
    },
    review.lang,
  );
}

/** Same rules the server applies (exhibits/input.ts), checked early so the curator is not surprised at the end. */
export function reviewProblem(review: ReviewState, description: string): string | null {
  const name = review.fields.name.trim();
  if (name.length < FIELD_LIMITS.name.min) return "Укажите название экспоната";
  if (name.length > FIELD_LIMITS.name.max) return `Название длиннее ${FIELD_LIMITS.name.max} символов`;
  if (description.length < FIELD_LIMITS.description.min) {
    return "Описание слишком короткое: нужно хотя бы 30 символов, гид рассказывает только по нему";
  }
  if (review.fields.era.trim().length > FIELD_LIMITS.era) return `Датировка длиннее ${FIELD_LIMITS.era} символов`;
  if (review.fields.inventoryNo.trim().length > FIELD_LIMITS.inventoryNo) return `Инв. № длиннее ${FIELD_LIMITS.inventoryNo} символов`;
  return null;
}

const ORDER: CardField[] = ["name", "era", "material", "dimensions", "inventoryNo", "description"];

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm transition ${
        on ? "border-turquoise bg-turquoise-soft font-semibold text-ink" : "border-dashed border-ink-soft/40 bg-sand/60 text-ink-soft"
      }`}
    >
      {on ? "✓ " : "+ "}
      {children}
    </button>
  );
}

export function ReviewStep({
  value,
  onChange,
  extraction,
  suggestions,
  suggestionsBusy,
  suggestionsError,
  onNext,
}: {
  value: ReviewState;
  onChange: (v: ReviewState) => void;
  extraction: CardExtraction | null;
  suggestions: PhotoSuggestions | null;
  suggestionsBusy: boolean;
  suggestionsError: ApiError | null;
  onNext: () => void;
}) {
  const setField = (field: CardField, text: string) => onChange({ ...value, fields: { ...value.fields, [field]: text } });
  const description = composedDescription(value, suggestions);
  const problem = reviewProblem(value, description);

  return (
    <div className="space-y-5">
      <label className="block">
        <span className="text-sm font-semibold">Язык карточки</span>
        <select value={value.lang} onChange={(e) => onChange({ ...value, lang: e.target.value as Lang })} className={inputClass}>
          <option value="kk">Қазақша</option>
          <option value="ru">Русский</option>
          <option value="en">English</option>
        </select>
      </label>

      {/* Grouped read-back card (pattern: Kit "Did we get everything right?", Lloyds): small label over each value */}
      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-sand-2">
        <header className="flex items-center justify-between gap-3 border-b border-sand-2 px-4 py-3">
          <h3 className="font-semibold">{extraction ? "Всё ли мы прочитали верно?" : "Данные экспоната"}</h3>
          {extraction && <span className="rounded-full bg-turquoise-soft px-2.5 py-1 text-[11px] font-semibold text-turquoise">из карточки</span>}
        </header>
        <div className="divide-y divide-sand-2">
          {ORDER.map((field) => {
            const extracted = extraction?.fields[field];
            const fromDoc = extracted && value.fields[field].trim() === extracted.value;
            const Input = field === "description" ? "textarea" : "input";
            return (
              <label key={field} className="block px-4 py-3 focus-within:bg-sand/40">
                <span className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-soft">
                  {CARD_FIELD_LABEL[field]}
                  {(field === "name" || field === "description") && " *"}
                  {fromDoc && <span className="rounded-full bg-turquoise-soft px-2 py-0.5 text-[10px] font-semibold text-turquoise">из документа</span>}
                  {extracted && !fromDoc && <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] text-ink-soft">изменено куратором</span>}
                </span>
                <Input
                  value={value.fields[field]}
                  onChange={(e) => setField(field, e.target.value)}
                  placeholder="—"
                  className="mt-1 w-full resize-none bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-ink-soft/40"
                  {...(field === "description" ? { rows: 6 } : {})}
                />
                {extracted && <span className="mt-1 block text-xs text-ink-soft">На карточке: «{extracted.snippet}»</span>}
              </label>
            );
          })}
        </div>
      </section>

      {extraction && extraction.rejected.length > 0 && (
        <Notice tone="info">
          Отброшено как не подтверждённое текстом карточки:{" "}
          {extraction.rejected.map((r) => `${CARD_FIELD_LABEL[r.field]} «${r.value}»`).join(", ")}.
        </Notice>
      )}

      {extraction?.transcript && (
        <details className="rounded-xl bg-white px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">Распознанный текст карточки</summary>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-ink-soft">{extraction.transcript}</pre>
        </details>
      )}

      <section className="rounded-2xl border border-dashed border-ink-soft/30 bg-sand/40 p-4">
        <h3 className="text-sm font-semibold text-ink-soft">
          Подсказки ИИ по фото <span className="ml-1 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] text-gold">требует проверки</span>
        </h3>
        <p className="mt-1 text-xs text-ink-soft">Это догадки по изображению, а не факты. В описание попадает только то, что вы отметите.</p>
        {suggestionsBusy && <div className="mt-3"><Spinner label="Смотрим на фото…" /></div>}
        {suggestionsError && <div className="mt-3"><ApiErrorNotice error={suggestionsError} /></div>}
        {suggestions && (
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.objectType && (
              <Chip on={value.acceptedObjectType} onClick={() => onChange({ ...value, acceptedObjectType: !value.acceptedObjectType })}>
                Тип: {suggestions.objectType}
              </Chip>
            )}
            {suggestions.material &&
              (value.fields.material.trim() && value.fields.material.trim() !== suggestions.material ? (
                // A guess from pixels never overwrites what the card or the curator wrote.
                <span className="rounded-full border border-dashed border-ink-soft/30 px-3 py-1.5 text-sm text-ink-soft/70" title="Поле «Материал» уже заполнено">
                  Материал: {suggestions.material} (поле уже заполнено)
                </span>
              ) : (
                <Chip
                  on={value.fields.material.trim() === suggestions.material}
                  onClick={() => setField("material", value.fields.material.trim() === suggestions.material ? "" : suggestions.material!)}
                >
                  Материал: {suggestions.material}
                </Chip>
              ))}
            {suggestions.tags.map((tag) => {
              const on = value.acceptedTags.includes(tag);
              return (
                <Chip
                  key={tag}
                  on={on}
                  onClick={() => onChange({ ...value, acceptedTags: on ? value.acceptedTags.filter((t) => t !== tag) : [...value.acceptedTags, tag] })}
                >
                  {tag}
                </Chip>
              );
            })}
            {!suggestions.objectType && !suggestions.material && suggestions.tags.length === 0 && (
              <span className="text-sm text-ink-soft">Модель не уверена ни в одной подсказке.</span>
            )}
          </div>
        )}
      </section>

      <details className="rounded-xl bg-white px-4 py-3 text-sm" open>
        <summary className="cursor-pointer font-semibold">Текст, по которому будет рассказывать гид</summary>
        <p className="mt-2 whitespace-pre-wrap text-ink-soft">{description || "—"}</p>
      </details>

      {problem && <Notice tone="error">{problem}</Notice>}
      <button className={primaryButton} disabled={Boolean(problem)} onClick={onNext}>
        Далее: перевод →
      </button>
    </div>
  );
}

"use client";
import { useState } from "react";
import { blobToImageData, rgbaToBlob } from "@/lib/cv/browser-image";
import { loadOpenCV } from "@/lib/cv/load-opencv";
import { scanDocument } from "@/lib/cv/opencv-ops";
import type { Quad } from "@/lib/cv/quad";
import type { CardExtraction } from "@/lib/scan/extraction";
import { ApiErrorNotice, callApi, CaptureButton, Notice, primaryButton, secondaryButton, Spinner, type ApiError } from "@/components/scan/ui";

/** Card photos are decoded at this size: enough for small print, light on phone memory. */
const CARD_DECODE_SIDE = 2400;

export interface CardResult {
  originalUrl: string;
  originalSize: { width: number; height: number };
  quad: Quad | null;
  cleaned: Blob | null;
  cleanedUrl: string | null;
  extraction: (CardExtraction & { provider: string }) | null;
}

export function CardStep({
  value,
  onChange,
  onNext,
}: {
  value: CardResult | null;
  onChange: (v: CardResult | null) => void;
  onNext: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [cvError, setCvError] = useState<string | null>(null);

  async function extract(card: CardResult, image: Blob) {
    setBusy("Читаем карточку (модель зрения)…");
    setError(null);
    const form = new FormData();
    form.set("image", image, "card.png");
    const res = await callApi<CardExtraction & { provider: string }>("/api/scan/extract", { method: "POST", body: form });
    if (res.ok) onChange({ ...card, extraction: res.data });
    else setError(res.error);
    setBusy(null);
  }

  async function onFile(file: File) {
    setError(null);
    setCvError(null);
    const originalUrl = URL.createObjectURL(file);
    let card: CardResult = { originalUrl, originalSize: { width: 1, height: 1 }, quad: null, cleaned: null, cleanedUrl: null, extraction: null };
    onChange(card);
    let toRead: Blob = file;
    try {
      setBusy("Загружаем OpenCV…");
      const cv = await loadOpenCV();
      setBusy("Ищем контур карточки и выравниваем перспективу…");
      const image = await blobToImageData(file, CARD_DECODE_SIDE);
      const scan = scanDocument(cv, image);
      const cleaned = await rgbaToBlob(scan.cleaned, "image/png");
      card = {
        ...card,
        originalSize: { width: image.width, height: image.height },
        quad: scan.quad,
        cleaned,
        cleanedUrl: URL.createObjectURL(cleaned),
      };
      onChange(card);
      toRead = cleaned;
    } catch (e) {
      // Without OpenCV the original photo still goes to the model.
      setCvError(e instanceof Error ? e.message : String(e));
    }
    await extract(card, toRead);
  }

  const fieldsFound = value?.extraction ? Object.keys(value.extraction.fields).length : 0;

  return (
    <div className="space-y-4">
      {!value && (
        <CaptureButton
          label="Поместите карточку целиком в рамку"
          hint="Инвентарная карточка или этикетка: весь лист в кадре, на тёмном фоне"
          kind="document"
          onFile={onFile}
        />
      )}

      {value && (
        <div className="grid grid-cols-2 gap-3">
          <figure>
            <div className="relative overflow-hidden rounded-xl bg-sand-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.originalUrl} alt="Снимок карточки" className="block w-full" />
              {value.quad && (
                <svg
                  className="absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${value.originalSize.width} ${value.originalSize.height}`}
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <polygon
                    points={value.quad.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="rgba(42,157,143,0.15)"
                    stroke="#2a9d8f"
                    strokeWidth={Math.max(value.originalSize.width, value.originalSize.height) / 150}
                  />
                </svg>
              )}
            </div>
            <figcaption className="mt-1 text-xs text-ink-soft">До: {value.quad ? "контур найден" : "контур не найден, весь кадр"}</figcaption>
          </figure>
          <figure>
            <div className="overflow-hidden rounded-xl border border-sand-2 bg-white">
              {value.cleanedUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={value.cleanedUrl} alt="Выровненная карточка" className="block w-full" />
              ) : (
                <div className="aspect-[3/4]" />
              )}
            </div>
            <figcaption className="mt-1 text-xs text-ink-soft">После: перспектива + контраст</figcaption>
          </figure>
        </div>
      )}

      {busy && <Spinner label={busy} />}
      {cvError && <Notice tone="warn">OpenCV недоступен ({cvError}): модели отправлен исходный снимок.</Notice>}
      {error && <ApiErrorNotice error={error} />}

      {value?.extraction && (
        <Notice tone={fieldsFound > 0 ? "ok" : "warn"}>
          {fieldsFound > 0 ? `✓ Найдено полей: ${fieldsFound}. ` : "На карточке не найдено ни одного поля. "}
          {value.extraction.rejected.length > 0 &&
            `Отброшено ${value.extraction.rejected.length}: их нет в распознанном тексте карточки. `}
          Каждое поле — дословно из документа, проверьте на следующем шаге.
        </Notice>
      )}
      {value?.extraction?.provider === "nvidia" && (
        <Notice tone="warn">
          OpenAI недоступен, карточку прочитала резервная модель NVIDIA. Она хуже распознаёт казахские буквы (Қ, Ұ, Ө…): сверьте каждое поле с
          фото карточки.
        </Notice>
      )}

      {value && !busy && (
        <div className="grid gap-3">
          <button className={primaryButton} onClick={onNext}>
            {value.extraction ? "Далее: проверка полей →" : "Заполнить поля вручную →"}
          </button>
          {error && value.cleaned && !error.missingEnv && (
            <button className={secondaryButton} onClick={() => void extract(value, value.cleaned!)}>
              Повторить распознавание
            </button>
          )}
          <label className={`${secondaryButton} cursor-pointer text-center`}>
            Переснять карточку
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void onFile(f);
              }}
            />
          </label>
        </div>
      )}
      {!value && (
        <button className={secondaryButton} onClick={onNext}>
          Карточки нет — заполнить вручную
        </button>
      )}
    </div>
  );
}

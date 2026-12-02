"use client";
import Link from "next/link";
import { useState } from "react";
import { blobToImageData, urlToImageData } from "@/lib/cv/browser-image";
import { loadOpenCV } from "@/lib/cv/load-opencv";
import { hashThumbnail, measureQuality } from "@/lib/cv/opencv-ops";
import { dHash, findDuplicates, type DuplicateMatch, type HashedExhibit } from "@/lib/cv/phash";
import { ANALYSIS_MAX_SIDE, assessQuality, type QualityReport } from "@/lib/cv/quality";
import type { Exhibit } from "@/lib/exhibits/types";
import { displayName } from "@/lib/exhibits/view";
import { mediaUrl } from "@/lib/storage/media";
import { CaptureButton, Notice, primaryButton, secondaryButton, Spinner } from "@/components/scan/ui";

export interface PhotoResult {
  file: File;
  url: string;
  quality: QualityReport | null;
  overridden: boolean;
  duplicates: DuplicateMatch[];
}

/** Hashes of the catalogue photos, computed once per page load in the browser. */
let catalogueHashes: Promise<HashedExhibit[]> | null = null;

async function hashCatalogue(): Promise<HashedExhibit[]> {
  const cv = await loadOpenCV();
  const res = await fetch("/api/exhibits");
  if (!res.ok) throw new Error(`/api/exhibits: HTTP ${res.status}`);
  const { exhibits } = (await res.json()) as { exhibits: Exhibit[] };
  const hashed: HashedExhibit[] = [];
  for (const ex of exhibits) {
    const url = mediaUrl(ex.photo);
    if (!url) continue;
    try {
      const image = await urlToImageData(url, 256);
      hashed.push({ id: ex.id, name: displayName(ex, ["ru", "kk", "en"]) ?? ex.id, hash: dHash(hashThumbnail(cv, image)) });
    } catch {
      // One unreadable photo must not block the check for the others.
    }
  }
  return hashed;
}

export function PhotoStep({ value, onChange, onNext }: { value: PhotoResult | null; onChange: (v: PhotoResult | null) => void; onNext: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [cvError, setCvError] = useState<string | null>(null);

  async function onFile(file: File) {
    const url = URL.createObjectURL(file);
    onChange({ file, url, quality: null, overridden: false, duplicates: [] });
    setCvError(null);
    try {
      setBusy("Загружаем OpenCV (один раз, ~13 МБ)…");
      const cv = await loadOpenCV();
      setBusy("Проверяем резкость и экспозицию…");
      const image = await blobToImageData(file, ANALYSIS_MAX_SIDE);
      const m = measureQuality(cv, image);
      const quality = assessQuality(m.sharpness, m.histogram);
      onChange({ file, url, quality, overridden: false, duplicates: [] });

      setBusy("Ищем похожие экспонаты в каталоге…");
      catalogueHashes ??= hashCatalogue().catch((e) => {
        catalogueHashes = null;
        throw e;
      });
      const duplicates = findDuplicates(dHash(hashThumbnail(cv, image)), await catalogueHashes);
      onChange({ file, url, quality, overridden: false, duplicates });
    } catch (error) {
      setCvError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  }

  const q = value?.quality;
  const canContinue = value && !busy && (!q || q.ok || value.overridden);

  return (
    <div className="space-y-4">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value.url} alt="Фото экспоната" className="aspect-[4/3] w-full rounded-2xl bg-sand-2 object-cover" />
      ) : (
        <CaptureButton label="Поместите экспонат целиком в рамку" hint="Целиком, на нейтральном фоне, без вспышки. Держите телефон ровно, освещение мягкое." onFile={onFile} />
      )}

      {busy && <Spinner label={busy} />}

      {cvError && (
        <Notice tone="warn">
          Автоматическая проверка недоступна: {cvError}. Оцените кадр сами и продолжайте.
        </Notice>
      )}

      {q && (
        <>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
            <span>Резкость: <b>{Math.round(q.sharpness)}</b></span>
            <span>Яркость: <b>{Math.round(q.stats.mean)}</b>/255</span>
            <span>Тени: <b>{Math.round(q.stats.darkClip * 100)}%</b></span>
            <span>Пересвет: <b>{Math.round(q.stats.brightClip * 100)}%</b></span>
          </p>
          {q.ok ? (
            <Notice tone="ok">✓ Кадр хороший: резкий и правильно экспонирован.</Notice>
          ) : (
            <Notice tone={value?.overridden ? "warn" : "error"}>
              <p className="font-semibold">Переснимите:</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {q.issues.map((issue) => (
                  <li key={issue.kind}>{issue.message}</li>
                ))}
              </ul>
              {value?.overridden && <p className="mt-2">Куратор решил оставить этот кадр.</p>}
            </Notice>
          )}
        </>
      )}

      {value?.duplicates.map((d) => (
        <Notice key={d.id} tone="warn">
          ⚠ Похоже на уже оцифрованный экспонат{" "}
          <Link href={`/admin/${d.id}`} className="font-semibold text-lapis underline" target="_blank">
            «{d.name}»
          </Link>{" "}
          (отличие {d.distance} из 64 бит перцептивного хэша). Проверьте, не дубликат ли это.
        </Notice>
      ))}

      {value && !busy && (
        <div className="grid gap-3">
          <button className={primaryButton} disabled={!canContinue} onClick={onNext}>
            Далее: карточка экспоната →
          </button>
          {q && !q.ok && !value.overridden && (
            <button className={secondaryButton} onClick={() => onChange({ ...value, overridden: true })}>
              Всё равно использовать этот кадр
            </button>
          )}
          <label className={`${secondaryButton} cursor-pointer text-center`}>
            Переснять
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
    </div>
  );
}

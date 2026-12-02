"use client";
/** Small shared pieces of the /scan wizard: big buttons, notices, field input styles, API call helper. */
import Link from "next/link";
import type { ReactNode } from "react";

export const inputClass =
  "mt-1.5 w-full rounded-xl border border-sand-2 bg-white px-4 py-3 text-[16px] outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20";

export const primaryButton =
  "w-full rounded-2xl bg-lapis px-5 py-4 text-base font-semibold text-white transition hover:bg-lapis-deep disabled:opacity-50";
export const secondaryButton =
  "w-full rounded-2xl border border-sand-2 bg-white px-5 py-4 text-base font-semibold text-lapis transition hover:bg-sand disabled:opacity-50";

function FileInput({ onFile, disabled, camera }: { onFile: (file: File) => void; disabled?: boolean; camera: boolean }) {
  return (
    <input
      type="file"
      accept="image/*"
      {...(camera ? { capture: "environment" as const } : {})}
      className="sr-only"
      disabled={disabled}
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // the same file can be chosen again after "переснять"
        if (file) onFile(file);
      }}
    />
  );
}

/**
 * Capture stage (pattern: DoorDash, LinkedIn, Cash App ID capture): a dark frame with corner guides
 * and the instruction inside it, capture tips under it, a round shutter, and an upload fallback
 * (Careem). The frame itself is also a tap target. On phones the shutter opens the rear camera.
 */
export function CaptureButton({
  label,
  hint,
  onFile,
  disabled,
  kind = "object",
}: {
  label: string;
  hint?: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  kind?: "object" | "document";
}) {
  return (
    <div className={`overflow-hidden rounded-3xl bg-lapis-deep text-white ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      <label className="relative block cursor-pointer p-5 pb-3">
        <div className={`relative mx-auto overflow-hidden rounded-2xl ring-1 ring-white/15 ${kind === "document" ? "aspect-[4/3]" : "aspect-square"}`}>
          {/* corner guides */}
          {["top-3 left-3 border-t-2 border-l-2 rounded-tl-lg", "top-3 right-3 border-t-2 border-r-2 rounded-tr-lg", "bottom-3 left-3 border-b-2 border-l-2 rounded-bl-lg", "bottom-3 right-3 border-b-2 border-r-2 rounded-br-lg"].map((c) => (
            <span key={c} className={`absolute h-8 w-8 border-white/90 ${c}`} aria-hidden />
          ))}
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-ink">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-turquoise-soft text-turquoise" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </span>
            <span className="text-sm leading-snug font-semibold">{label}</span>
          </div>
        </div>
        <FileInput onFile={onFile} disabled={disabled} camera />
      </label>
      {hint && (
        <details className="px-5 text-center text-xs text-white/70">
          <summary className="cursor-pointer list-none underline-offset-4 hover:underline">ⓘ Советы по съёмке</summary>
          <p className="mx-auto mt-2 max-w-xs leading-relaxed">{hint}</p>
        </details>
      )}
      <div className="flex items-center justify-between px-6 pt-4 pb-6">
        <label className="cursor-pointer text-sm font-semibold text-white/80 hover:text-white">
          Из галереи
          <FileInput onFile={onFile} disabled={disabled} camera={false} />
        </label>
        <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-full ring-4 ring-white/80" aria-label={label}>
          <span className="h-12 w-12 rounded-full bg-white transition active:scale-90" />
          <FileInput onFile={onFile} disabled={disabled} camera />
        </label>
        <span className="w-[5.5rem]" aria-hidden />
      </div>
    </div>
  );
}

type Tone = "error" | "warn" | "ok" | "info";
const TONE: Record<Tone, string> = {
  error: "bg-red-50 text-danger border-red-200",
  warn: "bg-gold-soft text-ink border-gold/30",
  ok: "bg-turquoise-soft text-ink border-turquoise/30",
  info: "bg-sand text-ink border-sand-2",
};

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <div className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${TONE[tone]}`}>{children}</div>;
}

export function Spinner({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-3 text-sm text-ink-soft" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-turquoise border-t-transparent" aria-hidden />
      {label}
    </p>
  );
}

export interface ApiError {
  field: string | null;
  message: string;
  missingEnv?: string;
}

/** fetch → JSON, with server `{ error }` bodies and network failures turned into ApiError. */
export async function callApi<T>(url: string, init: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: ApiError }> {
  try {
    const res = await fetch(url, init);
    const body = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: body?.error ?? { field: null, message: `Ошибка сервера (${res.status})` } };
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, error: { field: null, message: "Нет связи с сервером. Проверьте Wi-Fi и попробуйте ещё раз." } };
  }
}

export function ApiErrorNotice({ error }: { error: ApiError }) {
  return (
    <Notice tone={error.missingEnv ? "warn" : "error"}>
      {error.message}
      {error.missingEnv && (
        <>
          {" "}
          <Link href="/admin/new" className="font-semibold text-lapis underline">
            Открыть ручную форму
          </Link>
        </>
      )}
    </Notice>
  );
}

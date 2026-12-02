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

export function CaptureButton({
  label,
  hint,
  onFile,
  disabled,
}: {
  label: string;
  hint?: string;
  onFile: (file: File) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-turquoise/50 bg-white px-4 py-6 text-center hover:border-turquoise ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
    >
      <span className="text-4xl" aria-hidden>
        📷
      </span>
      <span className="text-lg font-semibold text-lapis">{label}</span>
      {hint && <span className="text-xs text-ink-soft">{hint}</span>}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // the same file can be chosen again after "переснять"
          if (file) onFile(file);
        }}
      />
    </label>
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

"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type FieldError = { field: string | null; message: string };

const input = "mt-1.5 w-full rounded-xl border border-sand-2 bg-white px-4 py-3 text-[15px] outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20";

export function NewExhibitForm() {
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<FieldError | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/exhibits", { method: "POST", body: new FormData(e.currentTarget) });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? { field: null, message: `Ошибка сервера (${res.status})` });
        return;
      }
      router.push(`/admin/${body.id}?created=1`);
    } catch {
      setError({ field: null, message: "Нет связи с сервером. Проверьте подключение и попробуйте ещё раз." });
    } finally {
      setBusy(false);
    }
  }

  const err = (field: string) =>
    error?.field === field ? <p className="mt-1.5 text-sm text-danger">{error.message}</p> : null;

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-6" noValidate>
      <div>
        <span className="text-sm font-semibold">Фото экспоната *</span>
        <label className="mt-1.5 flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-sand-2 bg-white text-center text-sm text-ink-soft hover:border-turquoise">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-full w-full object-cover" />
          ) : (
            <span>
              📷 Снять или выбрать фото
              <br />
              <span className="text-xs">JPG, PNG или WebP, до 15 МБ</span>
            </span>
          )}
          <input
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
          />
        </label>
        {err("photo")}
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className="block">
          <span className="text-sm font-semibold">Название *</span>
          <input name="name" maxLength={200} className={input} placeholder="Например: Бронзовый светильник" />
          {err("name")}
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Язык текста</span>
          <select name="lang" defaultValue="ru" className={input}>
            <option value="kk">Қазақша</option>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-semibold">Историческое описание *</span>
        <textarea name="description" rows={8} className={input} placeholder="Происхождение, датировка, материал, история находки, значение…" />
        {err("description")}
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-semibold">Период</span>
          <input name="era" maxLength={80} className={input} placeholder="XIV в." />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Инв. №</span>
          <input name="inventoryNo" maxLength={50} className={input} placeholder="КП-1234" />
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-semibold">3D-скан (необязательно)</span>
        <input name="model" type="file" accept=".glb,.usdz,model/gltf-binary" className={`${input} file:mr-3 file:rounded-lg file:border-0 file:bg-sand file:px-3 file:py-1.5`} />
        <span className="mt-1 block text-xs text-ink-soft">GLB или USDZ из Scaniverse / Reality Composer (iPhone с LiDAR)</span>
        {err("model")}
      </label>

      {error && !error.field && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-danger">{error.message}</p>}

      <button disabled={busy} className="w-full rounded-xl bg-lapis px-5 py-4 font-semibold text-white transition hover:bg-lapis-deep disabled:opacity-50">
        {busy ? "Сохраняем…" : "Сохранить и создать QR"}
      </button>
    </form>
  );
}

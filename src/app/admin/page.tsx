import Link from "next/link";
import { connection } from "next/server";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { displayName } from "@/lib/exhibits/view";
import { LANGS } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

export default async function AdminHome() {
  await connection(); // node:sqlite is synchronous: without this the list would be frozen at build time
  const exhibits = listExhibits(getDb());
  return (
    <main>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Экспонаты</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {exhibits.length} в каталоге. У каждого есть карточка для посетителей и QR-этикетка.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/scan" className="rounded-xl bg-turquoise px-5 py-3 text-sm font-semibold text-white hover:opacity-90">
            📱 С телефона за 60 секунд
          </Link>
          <Link href="/admin/new" className="rounded-xl bg-lapis px-5 py-3 text-sm font-semibold text-white hover:bg-lapis-deep">
            Оцифровать экспонат
          </Link>
        </div>
      </div>
      <ul className="divide-y divide-sand-2 overflow-hidden rounded-2xl bg-white shadow-sm">
        {exhibits.map((ex) => {
          const photo = mediaUrl(ex.photo);
          return (
            <li key={ex.id} className="flex items-center gap-4 p-3 sm:p-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-sand-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo && <img src={photo} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{displayName(ex, ["ru", "kk", "en"]) ?? "Без названия"}</p>
                <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  <span className="font-mono text-ink-soft">{ex.id}</span>
                  {LANGS.map((l) => (
                    <span
                      key={l}
                      title={ex.texts[l] ? (ex.texts[l]!.verified ? "проверено" : "не проверено куратором") : "нет текста"}
                      className={`rounded px-1.5 font-semibold uppercase ${
                        ex.texts[l] ? (ex.texts[l]!.verified ? "bg-turquoise-soft text-turquoise" : "bg-gold-soft text-gold") : "bg-sand text-ink-soft/50 line-through"
                      }`}
                    >
                      {l}
                    </span>
                  ))}
                  {ex.model && <span className="rounded bg-lapis/10 px-1.5 font-semibold text-lapis">3D</span>}
                </p>
              </div>
              <div className="flex shrink-0 gap-2 text-sm">
                <Link href={`/e/${ex.id}`} className="rounded-lg px-3 py-2 text-ink-soft hover:bg-sand">Карточка</Link>
                <Link href={`/admin/${ex.id}`} className="rounded-lg bg-sand px-3 py-2 font-semibold text-lapis hover:bg-sand-2">QR</Link>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

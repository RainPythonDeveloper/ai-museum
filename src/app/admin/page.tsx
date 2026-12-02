import Link from "next/link";
import { connection } from "next/server";
import { ExhibitTable, type ExhibitRow } from "@/components/admin/ExhibitTable";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import type { ExhibitCategory } from "@/lib/exhibits/types";
import { displayName } from "@/lib/exhibits/view";
import { LANGS } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

const CATEGORY_RU: Record<ExhibitCategory, string> = {
  monument: "Памятник",
  batyr: "Батыр",
  nature: "Природа",
  artifact: "Артефакт",
};

export default async function AdminHome() {
  await connection(); // node:sqlite is synchronous: without this the list would be frozen at build time
  const exhibits = listExhibits(getDb());
  const rows: ExhibitRow[] = exhibits
    .slice()
    .reverse() // newest first: what the curator just digitized is on top
    .map((ex) => ({
      id: ex.id,
      name: displayName(ex, ["ru", "kk", "en"]) ?? "Без названия",
      photo: mediaUrl(ex.photo),
      status: ex.status,
      category: ex.category,
      categoryLabel: CATEGORY_RU[ex.category],
      langs: LANGS.map((l) => ({ lang: l, state: ex.texts[l] ? (ex.texts[l]!.verified ? "verified" : "unverified") : "missing" })),
      has3d: Boolean(ex.model || ex.modelIos),
      updatedAt: ex.updatedAt,
    }));

  return (
    <main>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Экспонаты</h1>
          <p className="mt-1 text-sm text-ink-soft">У каждого экспоната есть карточка для посетителей и QR-этикетка.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/new" className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-ink ring-1 ring-sand-2 hover:ring-lapis">
            Ввести вручную
          </Link>
          <Link href="/scan" className="rounded-xl bg-lapis px-5 py-3 text-sm font-semibold text-white hover:bg-lapis-deep">
            Оцифровать с телефона
          </Link>
        </div>
      </div>
      <ExhibitTable rows={rows} />
    </main>
  );
}

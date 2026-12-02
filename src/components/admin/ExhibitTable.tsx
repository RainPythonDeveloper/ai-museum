"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

export type ExhibitRow = {
  id: string;
  name: string;
  photo: string | null;
  status: "draft" | "published";
  category: string;
  categoryLabel: string;
  langs: { lang: string; state: "verified" | "unverified" | "missing" }[];
  has3d: boolean;
  updatedAt: string;
};

type Tab = "all" | "published" | "draft";

/**
 * Curator list. Patterns: stat tiles over the table (Slite, Vanta), status tabs + search
 * (Hashnode), a table with status pills and row actions (Fresha); stacked rows on phones.
 */
export function ExhibitTable({ rows }: { rows: ExhibitRow[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");

  const counts = {
    all: rows.length,
    published: rows.filter((r) => r.status === "published").length,
    draft: rows.filter((r) => r.status === "draft").length,
  };
  const fullyTranslated = rows.filter((r) => r.langs.every((l) => l.state !== "missing")).length;
  const needsCheck = rows.filter((r) => r.langs.some((l) => l.state === "unverified")).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => (tab === "all" || r.status === tab) && (!q || r.name.toLowerCase().includes(q) || r.id.includes(q)));
  }, [rows, tab, query]);

  const stats = [
    { label: "В каталоге", value: rows.length, tone: "bg-white" },
    { label: "Переведено на 3 языка", value: fullyTranslated, tone: "bg-turquoise-soft" },
    { label: "Ждут проверки перевода", value: needsCheck, tone: needsCheck ? "bg-gold-soft" : "bg-white" },
    { label: "С 3D-моделью", value: rows.filter((r) => r.has3d).length, tone: "bg-white" },
  ];

  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className={`rounded-2xl px-4 py-3 ring-1 ring-sand-2 ${s.tone}`}>
            <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
            <p className="mt-0.5 text-xs text-ink-soft">{s.label}</p>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" className="flex gap-1 rounded-xl bg-sand-2/60 p-1 text-sm">
          {(
            [
              ["all", "Все"],
              ["published", "Опубликованы"],
              ["draft", "Черновики"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${tab === id ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
            >
              {label} <span className="text-ink-soft tabular-nums">{counts[id]}</span>
            </button>
          ))}
        </div>
        <label className="relative sm:w-72">
          <span className="sr-only">Поиск</span>
          <svg viewBox="0 0 24 24" className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по названию или id"
            className="w-full rounded-xl bg-white py-2.5 pr-3 pl-9 text-sm ring-1 ring-sand-2 outline-none focus:ring-2 focus:ring-turquoise/40"
          />
        </label>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl bg-white ring-1 ring-sand-2">
        <table className="w-full text-sm">
          <thead className="hidden border-b border-sand-2 text-left text-xs text-ink-soft sm:table-header-group">
            <tr>
              <th className="px-4 py-3 font-medium">Экспонат</th>
              <th className="px-4 py-3 font-medium">Категория</th>
              <th className="px-4 py-3 font-medium">Языки</th>
              <th className="px-4 py-3 font-medium">Статус</th>
              <th className="px-4 py-3 text-right font-medium">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-2">
            {visible.map((r) => (
              <tr key={r.id} className="group flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:table-row sm:p-0 hover:bg-sand/40">
                <td className="flex min-w-0 flex-1 items-center gap-3 sm:px-4 sm:py-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-sand-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.photo && <img src={r.photo} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0">
                    <Link href={`/admin/${r.id}`} className="block truncate font-semibold hover:text-lapis">
                      {r.name}
                    </Link>
                    <p className="truncate font-mono text-xs text-ink-soft">{r.id}</p>
                  </div>
                </td>
                <td className="hidden text-ink-soft sm:table-cell sm:px-4">{r.categoryLabel}</td>
                <td className="sm:px-4">
                  <span className="flex gap-1">
                    {r.langs.map((l) => (
                      <span
                        key={l.lang}
                        title={l.state === "verified" ? "проверено" : l.state === "unverified" ? "машинный перевод, не проверен" : "нет текста"}
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase ${
                          l.state === "verified" ? "bg-turquoise-soft text-turquoise" : l.state === "unverified" ? "bg-gold-soft text-gold" : "bg-sand text-ink-soft/50 line-through"
                        }`}
                      >
                        {l.lang}
                      </span>
                    ))}
                    {r.has3d && <span className="rounded-md bg-lapis/10 px-1.5 py-0.5 text-[11px] font-semibold text-lapis">3D</span>}
                  </span>
                </td>
                <td className="sm:px-4">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                      r.status === "published" ? "bg-turquoise-soft text-turquoise" : "bg-sand text-ink-soft"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${r.status === "published" ? "bg-turquoise" : "bg-ink-soft"}`} />
                    {r.status === "published" ? "Опубликован" : "Черновик"}
                  </span>
                </td>
                <td className="ml-auto sm:px-4 sm:text-right">
                  <span className="inline-flex gap-1">
                    <Link href={`/e/${r.id}`} className="rounded-lg px-3 py-2 text-ink-soft hover:bg-sand hover:text-ink">
                      Карточка
                    </Link>
                    <Link href={`/admin/${r.id}`} className="rounded-lg bg-lapis px-3 py-2 font-semibold text-white hover:bg-lapis-deep">
                      QR
                    </Link>
                  </span>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-soft">
                  Ничего не найдено
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

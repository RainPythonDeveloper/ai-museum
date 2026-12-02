import type { Metadata } from "next";
import Link from "next/link";
import { ScanWizard } from "@/components/scan/ScanWizard";

export const metadata: Metadata = { title: "Оцифровка за 60 секунд · AI Museum" };

/** Curator's phone wizard (brief 3.1). The desktop form at /admin/new stays as the manual path. */
export default function ScanPage() {
  return (
    <div lang="ru" className="flex flex-1 flex-col bg-sand">
      <header className="border-b border-sand-2 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <Link href="/admin" className="font-serif text-lg font-semibold text-lapis">
            AI Museum · Оцифровка
          </Link>
          <Link href="/admin/new" className="text-sm text-ink-soft hover:text-ink">
            Ручной ввод
          </Link>
        </div>
      </header>
      <main className="flex-1 px-4 py-5">
        <ScanWizard />
      </main>
    </div>
  );
}

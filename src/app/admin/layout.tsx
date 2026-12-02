import Link from "next/link";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div lang="ru" className="flex flex-1 flex-col">
      <header className="no-print border-b border-sand-2 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/admin" className="font-serif text-lg font-semibold text-lapis">
            AI Museum · Куратор
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link href="/" className="text-ink-soft hover:text-ink">Сайт для посетителей</Link>
            <Link href="/admin/new" className="rounded-full bg-lapis px-4 py-1.5 font-semibold text-white hover:bg-lapis-deep">
              + Экспонат
            </Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">{children}</div>
    </div>
  );
}

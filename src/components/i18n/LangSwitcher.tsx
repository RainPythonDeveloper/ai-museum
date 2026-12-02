import Link from "next/link";
import { LANGS, LANG_LABEL, type Lang } from "@/lib/i18n/locales";

export function LangSwitcher({ lang, basePath, dark = false }: { lang: Lang; basePath: string; dark?: boolean }) {
  return (
    <nav aria-label="Language" className={`flex rounded-full p-1 text-xs font-semibold backdrop-blur ${dark ? "bg-black/35" : "bg-white/80 shadow-sm"}`}>
      {LANGS.map((l) => (
        <Link
          key={l}
          href={`${basePath}?lang=${l}`}
          replace
          scroll={false}
          aria-current={l === lang ? "true" : undefined}
          className={`rounded-full px-3 py-1.5 transition ${
            l === lang ? "bg-white text-lapis" : dark ? "text-white/85 hover:text-white" : "text-ink-soft hover:text-ink"
          }`}
        >
          {LANG_LABEL[l]}
        </Link>
      ))}
    </nav>
  );
}

import Link from "next/link";
import { LANGS, LANG_LABEL, type Lang } from "@/lib/i18n/locales";

/** kk / ru / en. `dark` = glass pill on imagery (kiosk look), otherwise the light admin style. */
export function LangSwitcher({ lang, basePath, dark = false }: { lang: Lang; basePath: string; dark?: boolean }) {
  return (
    <nav aria-label="Language" className={dark ? "kl-pill kl-lang" : "flex rounded-full bg-white/80 p-1 text-xs font-semibold shadow-sm backdrop-blur"}>
      {LANGS.map((l) => (
        <Link
          key={l}
          href={`${basePath}?lang=${l}`}
          replace
          scroll={false}
          aria-current={l === lang ? "true" : undefined}
          className={
            dark
              ? "kl-lang__item"
              : `rounded-full px-3 py-1.5 transition ${l === lang ? "bg-white text-lapis" : "text-ink-soft hover:text-ink"}`
          }
        >
          {LANG_LABEL[l]}
        </Link>
      ))}
    </nav>
  );
}

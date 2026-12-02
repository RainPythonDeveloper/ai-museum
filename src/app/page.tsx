import Link from "next/link";
import { headers } from "next/headers";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { t } from "@/lib/i18n/dictionary";
import { pickLang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

export default async function Home(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits = listExhibits(getDb(), { status: "published" });

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16">
      <header className="flex items-center justify-between py-5">
        <span className="font-serif text-lg font-semibold text-lapis">AI Museum</span>
        <LangSwitcher lang={lang} basePath="/" />
      </header>

      <section className="rounded-3xl bg-lapis px-6 py-10 text-white sm:px-10">
        <p className="text-xs font-bold tracking-[0.2em] text-gold-soft uppercase">{t("museum", lang)}</p>
        <h1 className="mt-3 max-w-xl font-serif text-3xl leading-tight font-semibold sm:text-4xl">{t("tagline", lang)}</h1>
        <div className="ornament-band mt-8 h-5 w-full opacity-90" aria-hidden />
      </section>

      <h2 className="mt-10 mb-4 text-xs font-bold tracking-[0.18em] text-turquoise uppercase">
        {t("collection", lang)} · {exhibits.length}
      </h2>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {exhibits.map((ex) => {
          const picked = textFor(ex, lang);
          if (!picked) return null;
          const photo = mediaUrl(ex.photo);
          const era = eraFor(ex, lang);
          return (
            <li key={ex.id}>
              <Link href={`/e/${ex.id}?lang=${lang}`} className="group block overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md">
                <div className="aspect-[4/3] overflow-hidden bg-sand-2">
                  {photo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  )}
                </div>
                <div className="p-4">
                  {era && <p className="text-xs font-semibold text-gold">{era}</p>}
                  <p lang={picked.text.lang} className="mt-1 font-serif text-lg leading-snug font-semibold">{picked.text.name}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      <footer className="mt-14 flex flex-wrap gap-4 text-sm text-ink-soft">
        <Link href="/admin" className="underline underline-offset-4 hover:text-ink">Админка куратора</Link>
        <Link href={`/kiosk?lang=${lang}`} className="underline underline-offset-4 hover:text-ink">Kiosk 🖐</Link>
      </footer>
    </main>
  );
}

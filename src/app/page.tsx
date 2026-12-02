import Link from "next/link";
import { headers } from "next/headers";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { PassportHero, type PassportItem } from "@/components/passport/PassportHero";
import { RouteComplete } from "@/components/passport/RouteComplete";
import { SealBadge } from "@/components/passport/SealBadge";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { t } from "@/lib/i18n/dictionary";
import { pickLang } from "@/lib/i18n/locales";
import { pl } from "@/lib/passport/labels";
import { mediaUrl } from "@/lib/storage/media";

// Visitor home. The visitor is already here (often from a QR code), so the page speaks to them:
// their "Жолжазба" passport first, then the monuments of the route as rich cards. The list is
// server-rendered; the passport's progress hydrates from localStorage on the client.
export default async function Home(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits = listExhibits(getDb(), { status: "published" }).flatMap((ex) => {
    const picked = textFor(ex, lang);
    return picked ? [{ ex, text: picked.text, era: eraFor(ex, lang), photo: mediaUrl(ex.photo) }] : [];
  });
  const items: PassportItem[] = exhibits.map(({ ex, text }) => ({
    id: ex.id,
    name: text.name,
    nameLang: text.lang,
    href: `/e/${ex.id}?lang=${lang}`,
  }));
  const pad = (i: number) => String(i + 1).padStart(2, "0");

  return (
    <main className="pp-home mx-auto w-full max-w-5xl flex-1 px-5 pb-16">
      <header className="flex items-center justify-between py-5">
        <span className="font-serif text-lg font-semibold text-lapis">AI Museum</span>
        <LangSwitcher lang={lang} basePath="/" />
      </header>

      {items.length > 0 && (
        <>
          <PassportHero items={items} lang={lang} />
          <RouteComplete items={items.map(({ id, name }) => ({ id, name }))} lang={lang} />

          <h2 className="pp-section-title">
            {pl("onRoute", lang)} <span className="text-ink-soft">· {items.length}</span>
          </h2>
          <ol className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {exhibits.map(({ ex, text, era, photo }, i) => (
              <li key={ex.id}>
                <Link href={`/e/${ex.id}?lang=${lang}`} className="pp-card group">
                  {photo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" loading={i < 2 ? "eager" : "lazy"} className="pp-card__img" />
                  )}
                  <span className="pp-card__shade" aria-hidden />
                  <span className="pp-card__no" aria-hidden>{pad(i)}</span>
                  <SealBadge id={ex.id} label={pl("sealed", lang)} />
                  <span className="pp-card__text">
                    {era && <span className="pp-card__era">{era}</span>}
                    <span lang={text.lang} className="pp-card__name">{text.name}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}

      <footer className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-sand-2 pt-6 text-sm text-ink-soft">
        <span className="mr-auto">{t("museum", lang)}</span>
        <Link href={`/kiosk?lang=${lang}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">
          {pl("kiosk", lang)}
        </Link>
        <Link href="/admin" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">
          {pl("admin", lang)}
        </Link>
      </footer>
    </main>
  );
}

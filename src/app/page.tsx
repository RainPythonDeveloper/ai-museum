import Link from "next/link";
import { headers } from "next/headers";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { HeroDemo } from "@/components/landing/HeroDemo";
import { PassportHero, type PassportItem } from "@/components/passport/PassportHero";
import { RouteComplete } from "@/components/passport/RouteComplete";
import { SealBadge } from "@/components/passport/SealBadge";
import { pl } from "@/lib/passport/labels";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { EXHIBIT_CATEGORIES, type Exhibit, type ExhibitCategory } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { t, type Key } from "@/lib/i18n/dictionary";
import { pickLang, type Lang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

const CATEGORY_LABEL: Record<ExhibitCategory, Key> = {
  monument: "catMonument",
  batyr: "catBatyr",
  nature: "catNature",
  artifact: "catArtifact",
};

// Visitor home. Layout from Mobbin references: a full-bleed photo hero with one large headline
// (IKEA Museum), category chips (Vrbo, Agoda), horizontal rails of photo cards with the title on
// the image (Apple Maps guides, Airbnb), and numbered "how it works" steps (Beside, Airtasker).
export default async function Home(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits = listExhibits(getDb(), { status: "published" });
  const heroExhibit = exhibits.find((e) => e.id === "yasawi-mausoleum") ?? exhibits[0];
  const heroPhoto = heroExhibit ? mediaUrl(heroExhibit.photo) : null;
  const items: PassportItem[] = exhibits.flatMap((ex) => {
    const picked = textFor(ex, lang);
    return picked ? [{ id: ex.id, name: picked.text.name, nameLang: picked.text.lang, href: `/e/${ex.id}?lang=${lang}` }] : [];
  });
  const groups = EXHIBIT_CATEGORIES.map((c) => ({ category: c, items: exhibits.filter((e) => e.category === c) })).filter((g) => g.items.length > 0);

  return (
    <main className="flex-1 bg-sand">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-lapis-deep text-white">
        {heroPhoto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={heroPhoto} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/50 via-black/30 to-lapis-deep" />
        <div className="mx-auto flex min-h-[88svh] w-full max-w-6xl flex-col px-5 sm:px-8">
          <header className="flex items-center justify-between py-5">
            <span className="font-serif text-lg font-semibold tracking-wide">AI Museum</span>
            <LangSwitcher lang={lang} basePath="/" dark />
          </header>
          <div className="grid flex-1 items-end gap-10 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:pb-20">
            <div>
              <p className="text-xs font-semibold tracking-[0.22em] text-gold-soft uppercase">{t("heroEyebrow", lang)}</p>
              <h1 className="mt-4 font-serif text-[clamp(3rem,9vw,6.5rem)] leading-[0.95] font-semibold">{t("heroTitle", lang)}</h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/85">{t("heroLead", lang)}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#collection" className="rounded-full bg-white px-6 py-3.5 font-semibold text-lapis-deep transition hover:bg-sand">
                  {t("ctaExplore", lang)}
                </a>
                <a href="#how" className="rounded-full px-6 py-3.5 font-semibold text-white ring-1 ring-white/40 transition hover:bg-white/10">
                  {t("ctaHow", lang)}
                </a>
              </div>
            </div>
            <div className="mx-auto w-full max-w-[440px] lg:mr-0">
              <HeroDemo lang={lang} />
            </div>
          </div>
        </div>
      </section>

      {/* Live portrait teaser: Abylai Khan drag-to-reveal (/live/abylai-khan) */}
      <section className="mx-auto w-full max-w-6xl px-5 pt-10 sm:px-8">
        <Link
          href={`/live/abylai-khan?lang=${lang}`}
          className="group grid overflow-hidden rounded-3xl bg-lapis-deep text-white sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <div className="relative aspect-[4/5] overflow-hidden sm:aspect-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/live/abylai-khan/portrait.png" alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
          </div>
          <div className="flex flex-col justify-end gap-4 p-6 sm:p-10">
            <p className="text-xs font-semibold tracking-[0.22em] text-gold-soft uppercase">{t("liveEyebrow", lang)}</p>
            <p className="font-serif text-4xl leading-tight font-semibold">Абылай хан</p>
            <p className="max-w-md text-white/80">{t("liveTeaser", lang)}</p>
            <span className="inline-flex w-fit items-center rounded-full bg-white px-5 py-3 font-semibold text-lapis-deep">{t("liveOpen", lang)} →</span>
            <p className="text-xs text-white/60">{t("liveAiLabel", lang)}</p>
          </div>
        </Link>
      </section>

      {/* "Жолжазба" passport (Dako's immersive design): seals collected per visited exhibit */}
      {items.length > 0 && (
        <section className="pp-home mx-auto w-full max-w-6xl px-5 pt-10 sm:px-8">
          <PassportHero items={items} lang={lang} />
          <RouteComplete items={items.map(({ id, name }) => ({ id, name }))} lang={lang} />
        </section>
      )}

      {/* Collection: category chips + one rail per category */}
      <section id="collection" className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pt-12 sm:px-8">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-serif text-3xl font-semibold">{t("collection", lang)}</h2>
          <p className="text-sm text-ink-soft">
            {exhibits.length} {t("exhibitsCount", lang)}
          </p>
        </div>
        <nav aria-label={t("collection", lang)} className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
          <a href="#collection" className="shrink-0 rounded-full bg-lapis px-4 py-2 text-sm font-semibold text-white">
            {t("catAll", lang)}
          </a>
          {groups.map((g) => (
            <a
              key={g.category}
              href={`#cat-${g.category}`}
              className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink ring-1 ring-sand-2 transition hover:ring-lapis"
            >
              {t(CATEGORY_LABEL[g.category], lang)} <span className="text-ink-soft">{g.items.length}</span>
            </a>
          ))}
        </nav>

        {groups.map((g) => (
          <div key={g.category} id={`cat-${g.category}`} className="scroll-mt-6 pt-10">
            <h3 className="mb-4 text-lg font-semibold">{t(CATEGORY_LABEL[g.category], lang)}</h3>
            <ul className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
              {g.items.map((ex) => (
                <ExhibitTile key={ex.id} ex={ex} lang={lang} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pt-20 sm:px-8">
        <h2 className="font-serif text-3xl font-semibold">{t("ctaHow", lang)}</h2>
        <ol className="mt-8 grid gap-px overflow-hidden rounded-3xl bg-sand-2 sm:grid-cols-3">
          {(
            [
              ["step1Title", "step1Body"],
              ["step2Title", "step2Body"],
              ["step3Title", "step3Body"],
            ] as const
          ).map(([title, body], i) => (
            <li key={title} className="bg-white p-6 sm:p-8">
              <p className="font-mono text-sm text-gold">0{i + 1}</p>
              <p className="mt-6 text-xl font-semibold">{t(title, lang)}</p>
              <p className="mt-2 leading-relaxed text-ink-soft">{t(body, lang)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* For museums */}
      <section className="mx-auto w-full max-w-6xl px-5 pt-16 pb-20 sm:px-8">
        <div className="flex flex-col gap-6 rounded-3xl bg-lapis-deep p-8 text-white sm:flex-row sm:items-end sm:justify-between sm:p-10">
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-[0.22em] text-gold-soft uppercase">{t("forMuseums", lang)}</p>
            <p className="mt-3 text-2xl leading-snug font-semibold">{t("forMuseumsBody", lang)}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link href="/scan" className="rounded-full bg-white px-6 py-3.5 font-semibold text-lapis-deep transition hover:bg-sand">
              {t("startDigitizing", lang)}
            </Link>
            <Link href={`/kiosk?lang=${lang}`} className="rounded-full px-6 py-3.5 font-semibold ring-1 ring-white/40 transition hover:bg-white/10">
              {t("gestureKiosk", lang)}
            </Link>
          </div>
        </div>
        <footer className="mt-10 flex flex-wrap justify-between gap-4 text-sm text-ink-soft">
          <span>AI Museum · Astana Innovations case</span>
          <Link href="/admin" className="underline underline-offset-4 hover:text-ink">
            {t("curatorAdmin", lang)}
          </Link>
        </footer>
      </section>
    </main>
  );
}

function ExhibitTile({ ex, lang }: { ex: Exhibit; lang: Lang }) {
  const picked = textFor(ex, lang);
  if (!picked) return null;
  const photo = mediaUrl(ex.photo);
  const era = eraFor(ex, lang);
  return (
    <li className="w-[78%] shrink-0 snap-start sm:w-auto">
      {/* Card style shared with the passport (Dako's .pp-card in globals.css) */}
      <Link href={`/e/${ex.id}?lang=${lang}`} className="pp-card group">
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" className="pp-card__img" />
        )}
        <span className="pp-card__shade" aria-hidden />
        <SealBadge id={ex.id} label={pl("sealed", lang)} />
        <span className="pp-card__text">
          {era && <span className="pp-card__era">{era}</span>}
          <span lang={picked.text.lang} className="pp-card__name">
            {picked.text.name}
          </span>
        </span>
      </Link>
    </li>
  );
}

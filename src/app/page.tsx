import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { ArrowUpRight, Hand, History, LayoutGrid, QrCode, ScanLine } from "lucide-react";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { HeroDemo } from "@/components/landing/HeroDemo";
import { PassportHero, type PassportItem } from "@/components/passport/PassportHero";
import { RouteComplete } from "@/components/passport/RouteComplete";
import { GestureToggle } from "@/components/visitor/GestureToggle";
import { HomeGallery } from "@/components/visitor/HomeGallery";
import { Onboarding } from "@/components/visitor/Onboarding";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { textFor } from "@/lib/exhibits/view";
import { t } from "@/lib/i18n/dictionary";
import { pickLang } from "@/lib/i18n/locales";
import { loadJourneys } from "@/lib/journey/load";

// Visitor home in the kiosk's visual language (src/components/kiosk: dark imagery, glass, springs).
// Design references: the kiosk's own Gallery (cover flow, blurred ambient photo), visionOS window chrome
// (glass pills on imagery), Apple Music cover flow, Apple Maps guides list for the "more" section.
export default async function Home(props: PageProps<"/">) {
  await connection();
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits = listExhibits(getDb(), { status: "published" });
  // The collection opens on the Yasawi mausoleum (the museum's centrepiece) as card 1, so the pager starts at 1.
  const start = Math.max(0, exhibits.findIndex((e) => e.id === "yasawi-mausoleum"));
  const ordered = [...exhibits.slice(start), ...exhibits.slice(0, start)];
  const items: PassportItem[] = exhibits.flatMap((ex) => {
    const picked = textFor(ex, lang);
    return picked ? [{ id: ex.id, name: picked.text.name, nameLang: picked.text.lang, href: `/e/${ex.id}?lang=${lang}` }] : [];
  });
  const journeys = loadJourneys(undefined, undefined, () => {});
  const journeyExhibit = exhibits.find((e) => e.id === "yasawi-mausoleum" && journeys[e.id]) ?? exhibits.find((e) => journeys[e.id]);
  const journeyName = journeyExhibit ? textFor(journeyExhibit, lang)?.text.name : null;

  return (
    <main className="kl flex-1">
      {/* Stage: the cover flow fills the first screen */}
      <section className="kl-stage relative h-[100svh] min-h-[600px] overflow-hidden" aria-label={t("homeTitle", lang)}>
        <HomeGallery exhibits={ordered} lang={lang} />
        <header className="kl-topbar max-[429px]:justify-end">
          <Link href={`/?lang=${lang}`} className="kl-wordmark hidden min-[430px]:block">
            AI Museum
          </Link>
          <div className="flex items-center gap-2">
            <GestureToggle lang={lang} />
            <Onboarding lang={lang} />
            <LangSwitcher lang={lang} basePath="/" dark />
          </div>
        </header>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 pt-14 pb-20 sm:px-8">
        {/* Scan + how it works (the animated phone demo shows the QR → card → listen → ask flow) */}
        <section className="kl-panel grid gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center">
          <div>
            <span aria-hidden className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10 text-[#e9c77a] ring-1 ring-white/15">
              <QrCode className="h-7 w-7" strokeWidth={1.6} />
            </span>
            <h2 className="kl-h2 mt-6">{t("scanQrTitle", lang)}</h2>
            <p className="mt-3 max-w-lg text-[17px] leading-relaxed text-white/78">{t("scanQrBody", lang)}</p>
            <ol className="mt-8 grid gap-5 sm:grid-cols-3">
              {(
                [
                  ["step1Title", "step1Body"],
                  ["step2Title", "step2Body"],
                  ["step3Title", "step3Body"],
                ] as const
              ).map(([title, body], i) => (
                <li key={title} className="border-t border-white/15 pt-4">
                  <p className="text-sm font-semibold text-white">
                    <span className="mr-2 text-[#e9c77a] tabular-nums">{i + 1}</span>
                    {t(title, lang)}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/70">{t(body, lang)}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="mx-auto w-full max-w-[400px]">
            <HeroDemo lang={lang} />
          </div>
        </section>

        {/* More to explore */}
        <section className="mt-14" aria-labelledby="more-title">
          <h2 id="more-title" className="kl-h2">
            {t("moreToSee", lang)}
          </h2>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Link href={`/live/abylai-khan?lang=${lang}`} className="kl-panel kl-tile group grid grid-cols-[7.5rem_minmax(0,1fr)] overflow-hidden sm:grid-cols-[10rem_minmax(0,1fr)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/live/abylai-khan/portrait.png" alt="" className="h-full min-h-44 w-full object-cover" />
              <span className="flex flex-col justify-center gap-2 p-5 sm:p-6">
                <span className="text-sm text-[#e9c77a]">{t("liveEyebrow", lang)}</span>
                <span className="text-xl font-semibold text-white">{t("liveOpen", lang)}</span>
                <span className="text-sm leading-relaxed text-white/72">{t("liveTeaser", lang)}</span>
                <span className="text-xs text-white/60">{t("liveAiLabel", lang)}</span>
              </span>
            </Link>
            {journeyExhibit && (
              <Link
                href={`/kiosk?exhibit=${journeyExhibit.id}&view=journey&lang=${lang}`}
                className="kl-panel kl-tile group grid grid-cols-[7.5rem_minmax(0,1fr)] overflow-hidden sm:grid-cols-[10rem_minmax(0,1fr)]"
              >
                <span className="grid place-items-center bg-white/5 text-[#e9c77a]">
                  <History className="h-9 w-9" strokeWidth={1.4} aria-hidden />
                </span>
                <span className="flex flex-col justify-center gap-2 p-5 sm:p-6">
                  <span className="text-sm text-[#e9c77a]">{journeyName}</span>
                  <span className="text-xl font-semibold text-white">{t("journeyOpen", lang)}</span>
                  <span className="text-sm leading-relaxed text-white/72">{t("journeyBody", lang)}</span>
                </span>
              </Link>
            )}
            <Link href={`/kiosk?lang=${lang}`} className="kl-panel kl-tile flex items-start gap-4 p-5 sm:p-6">
              <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10 text-[#e9c77a] ring-1 ring-white/12">
                <Hand className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold text-white">{t("gestureKiosk", lang)}</span>
                <span className="mt-1 block text-sm leading-relaxed text-white/72">{t("kioskBody", lang)}</span>
              </span>
              <ArrowUpRight className="h-5 w-5 shrink-0 text-white/60" aria-hidden />
            </Link>
            <div className="kl-panel flex flex-col gap-4 p-5 sm:p-6">
              <div>
                <p className="text-lg font-semibold text-white">{t("forCurators", lang)}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/72">{t("curatorBody", lang)}</p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link href="/admin" className="kl-btn kl-btn--glass">
                  <LayoutGrid className="h-4 w-4" aria-hidden />
                  {t("curatorAdmin", lang)}
                </Link>
                <Link href="/scan" className="kl-btn kl-btn--glass">
                  <ScanLine className="h-4 w-4" aria-hidden />
                  {t("startDigitizing", lang)}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Passport: a seal per visited exhibit */}
        {items.length > 0 && (
          <section className="pp-home kl-passport mt-14">
            <PassportHero items={items} lang={lang} />
            <RouteComplete items={items.map(({ id, name }) => ({ id, name }))} lang={lang} />
          </section>
        )}

        <footer className="mt-14 flex flex-wrap justify-between gap-4 border-t border-white/10 pt-6 text-sm text-white/60">
          <span>AI Museum, Astana Innovations case</span>
          <span>{exhibits.length} {t("exhibitsCount", lang)}</span>
        </footer>
      </div>
    </main>
  );
}

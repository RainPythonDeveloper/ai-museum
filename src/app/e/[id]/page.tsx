import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ExhibitDock } from "@/components/exhibit/ExhibitDock";
import { GuideBar } from "@/components/guide/GuideBar";
import { ExhibitTabs, type ExhibitTab } from "@/components/exhibit/ExhibitTabs";
import { ExpandableText } from "@/components/exhibit/ExpandableText";
import { ListenChip } from "@/components/exhibit/ListenChip";
import { getLivePortrait } from "@/lib/live/portraits";
import { EssentialsButton } from "@/components/exhibit/EssentialsButton";
import { NextObjectCard } from "@/components/exhibit/NextObjectCard";
import { TextSizeControl } from "@/components/exhibit/TextSizeControl";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { ExhibitMedia } from "@/components/media/ExhibitMedia";
import { PassportStamp } from "@/components/passport/PassportStamp";
import { PlayerSheet } from "@/components/player/PlayerSheet";
import { ExhibitQuiz } from "@/components/quiz/ExhibitQuiz";
import { ExhibitStories } from "@/components/stories/ExhibitStories";
import { pickStoryFacts } from "@/lib/stories/pick-story-facts";
import { quoteSourceOf } from "@/lib/stories/labels";
import { getDb } from "@/lib/db/app-db";
import { nextExhibit } from "@/lib/exhibits/neighbors";
import { getExhibit, listExhibits } from "@/lib/exhibits/repository";
import type { ExhibitText } from "@/lib/exhibits/types";
import { displayName, eraFor, textFor, tourUrl } from "@/lib/exhibits/view";
import { LANG_NAME, t } from "@/lib/i18n/dictionary";
import { pickLang, type Lang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

export async function generateMetadata(props: PageProps<"/e/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const ex = getExhibit(getDb(), id);
  const name = ex ? displayName(ex) : null;
  return { title: name ? `${name} · AI Museum` : "AI Museum" };
}

// The visitor card that every QR code opens. Server-rendered, no app install, mobile-first.
// Layout (variation A of the Mobbin redesign, refs Mindtrip + DailyArt): full-bleed photo with
// title and a Listen chip, underlined tabs in the content sheet, and a docked mini player
// with the guide's question bar at the bottom.
export default async function ExhibitPage(props: PageProps<"/e/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const ex = getExhibit(getDb(), id);
  if (!ex || ex.status !== "published") notFound();
  const picked = textFor(ex, lang);
  if (!picked) notFound();
  const { text, isFallback } = picked;
  const photo = mediaUrl(ex.photo);
  const era = eraFor(ex, lang);
  const tour = tourUrl(ex.tourScene);
  const next = nextExhibit(listExhibits(getDb(), { status: "published" }), ex.id);
  const nextText = next ? textFor(next, lang)?.text : null;

  const tabs: ExhibitTab[] = [
    {
      id: "story",
      label: t("story", lang),
      content: (
        <>
          {isFallback && (
            <p className="mb-4 rounded-xl bg-gold-soft px-4 py-3 text-sm text-ink">
              {t("fallbackNote", lang)} <b>{LANG_NAME[text.lang][lang]}</b>
            </p>
          )}
          {text.origin === "machine_translation" && !text.verified && (
            <p className="mb-4 rounded-xl bg-turquoise-soft px-4 py-3 text-sm text-ink">{t("machineNote", lang)}</p>
          )}
          <ExpandableText
            key={`${ex.id}-${text.lang}`}
            text={text.description}
            heading={t(originalTextKey(text), lang)}
            more={t("readFull", lang)}
            less={t("readLess", lang)}
          />

          {/* FEATURE SLOTS (story tab): replace only your own marker line */}
          <ExhibitQuiz exhibitId={ex.id} lang={lang} labels={quizLabels(lang)} />
          {/* END FEATURE SLOTS */}

          {next && nextText && (
            <NextObjectCard
              href={`/e/${next.id}?lang=${lang}`}
              label={t("nextObject", lang)}
              name={nextText.name}
              nameLang={nextText.lang}
              era={eraFor(next, lang)}
              photo={mediaUrl(next.photo)}
            />
          )}
        </>
      ),
    },
  ];
  if (tour || ex.model) {
    tabs.push({
      id: "tour",
      label: tour ? t("tab360", lang) : t("tab3d", lang),
      content: (
        <>
          {tour && (
          <a
            href={tour}
            target="_blank"
            rel="noopener"
            className="flex items-center justify-between rounded-2xl bg-lapis px-5 py-4 text-white shadow-md transition hover:bg-lapis-deep"
          >
            <span>
              <span className="block font-semibold">{t("whereInMuseum", lang)}</span>
              <span className="text-sm text-white/75">{ex.tourScene} · {t("tourCredit", lang)}</span>
            </span>
            <span aria-hidden className="text-2xl">↗</span>
          </a>
          )}

          {/* FEATURE SLOTS (360° tab): 3D viewer and embedded tour */}
          <ExhibitMedia exhibit={ex} name={text.name} lang={lang} tour={tour} />
          {/* END FEATURE SLOTS */}
        </>
      ),
    });
  }
  tabs.push({
    id: "details",
    label: t("details", lang),
    content: (
      <dl className="divide-y divide-sand-2 rounded-2xl bg-white/70 px-4 text-sm">
        {era && <Row label={t("era", lang)} value={era} />}
        {ex.inventoryNo && <Row label={t("inventory", lang)} value={ex.inventoryNo} />}
        {text.source && (
          <Row
            label={t("textSource", lang)}
            value={
              <a href={text.source} target="_blank" rel="noopener" className="text-turquoise underline underline-offset-2">
                {text.origin === "wikipedia" ? "Wikipedia (CC BY-SA)" : new URL(text.source).hostname}
              </a>
            }
          />
        )}
        {ex.photoCredit && (
          <Row
            label={t("photo", lang)}
            value={
              ex.photoSource ? (
                <a href={ex.photoSource} target="_blank" rel="noopener" className="text-turquoise underline underline-offset-2">
                  {ex.photoCredit} · {ex.photoLicense}
                </a>
              ) : (
                `${ex.photoCredit} · ${ex.photoLicense ?? ""}`
              )
            }
          />
        )}
      </dl>
    ),
  });

  return (
    <main lang={text.lang} className="mx-auto w-full max-w-2xl flex-1 bg-sand pb-40">
      {/* Hero: full-bleed photo with a slow Ken Burns drift, title block and the two main actions */}
      <header className="card-hero">
        <div className="card-hero__media">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={text.name} className="card-hero__img" fetchPriority="high" />
          )}
          <div className="card-hero__shade" aria-hidden />
        </div>
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-4">
          <Link
            href={`/?lang=${lang}`}
            aria-label={t("allExhibits", lang)}
            title={t("allExhibits", lang)}
            className="card-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
          <div className="flex items-center gap-2">
            <TextSizeControl
              label={t("textSize", lang)}
              names={{ m: t("textSizeM", lang), l: t("textSizeL", lang), xl: t("textSizeXl", lang) }}
            />
            <LangSwitcher lang={lang} basePath={`/e/${ex.id}`} dark />
          </div>
        </div>
        <div className="card-hero__body">
          {era && (
            <p className="card-hero__era">
              <span className="card-hero__era-rule" aria-hidden />
              {era}
            </p>
          )}
          <h1 className="card-hero__title">{text.name}</h1>
          <div className="card-hero__actions">
            <ListenChip listen={t("listen", lang)} pause={t("pause", lang)} />
            <EssentialsButton label={t("essentials30", lang)} />
            {getLivePortrait(ex.id) && (
              <Link
                href={`/live/${ex.id}?lang=${lang}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
              >
                {t("liveOpen", lang)} →
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Content sheet overlapping the hero, with tabs */}
      <section className="relative z-10 -mt-6 rounded-t-[28px] bg-sand px-5 pt-5 sm:px-8">
        <ExhibitTabs tabs={tabs} />
      </section>

      <PassportStamp exhibitId={ex.id} ids={listExhibits(getDb(), { status: "published" }).map((e) => e.id)} name={text.name} lang={lang} />

      <ExhibitStories
        facts={pickStoryFacts(text.description)}
        photo={photo}
        name={text.name}
        era={era}
        lang={lang}
        textLang={text.lang}
        source={quoteSourceOf(text.origin)}
      />

      {/* Docked bar: mini player (slot:voice swaps the engine) + guide question bar (slot:guide) */}
      {/* slot:voice */}

      <PlayerSheet title={text.name} era={era} photo={photo} lang={lang} />

      <ExhibitDock
        text={text.description}
        lang={text.lang}
        title={text.name}
        eyebrow={t("story", lang)}
        photo={photo}
        labels={{ listen: t("listen", lang), pause: t("pause", lang), noVoice: t("noVoice", lang) }}
      >
        <GuideBar exhibitId={ex.id} lang={lang} />
      </ExhibitDock>
    </main>
  );
}

function quizLabels(lang: Lang) {
  return {
    title: t("quizTitle", lang),
    lead: t("quizLead", lang),
    start: t("quizStart", lang),
    loading: t("quizLoading", lang),
    correct: t("quizCorrect", lang),
    wrong: t("quizWrong", lang),
    source: t("quizSource", lang),
    next: t("quizNext", lang),
    finish: t("quizFinish", lang),
    score: t("quizScore", lang),
    retry: t("quizRetry", lang),
    error: t("quizError", lang),
    questionOf: t("quizQuestionOf", lang),
  };
}

/** Honest heading for the source text: "museum" only when the museum or a curator wrote it. */
function originalTextKey(text: ExhibitText) {
  if (text.origin === "museum" || text.origin === "curator") return "originalMuseumText" as const;
  if (text.origin === "wikipedia") return "originalWikipediaText" as const;
  return "originalText" as const;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

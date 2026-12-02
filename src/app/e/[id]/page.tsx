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
import { loadJourneys } from "@/lib/journey/load";
import { ArrowUpRight, ChevronLeft, History, Sparkles } from "lucide-react";
import { AskQuizActions, CardHint } from "@/components/visitor/CardActions";
import { GestureToggle } from "@/components/visitor/GestureToggle";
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
// Kiosk look (src/components/kiosk: ExhibitScene hero + glass sheets): blurred photo ambient, glass top bar,
// photo plate, big actions (Listen / Ask the guide / Quiz), glass segmented tabs, docked mini player with the
// guide's question bar. Design references: visionOS windows and segmented pickers, Apple Music now-playing,
// Mindtrip + DailyArt (the earlier Mobbin redesign) for the content order.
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
            <p className="kl-note mb-4">
              {t("fallbackNote", lang)} <b>{LANG_NAME[text.lang][lang]}</b>
            </p>
          )}
          {text.origin === "machine_translation" && !text.verified && (
            <p className="kl-note mb-4">{t("machineNote", lang)}</p>
          )}
          <ExpandableText
            key={`${ex.id}-${text.lang}`}
            text={text.description}
            heading={t(originalTextKey(text), lang)}
            more={t("readFull", lang)}
            less={t("readLess", lang)}
          />

          {/* FEATURE SLOTS (story tab): replace only your own marker line */}
          <div id="quiz" className="scroll-mt-24">
            <ExhibitQuiz exhibitId={ex.id} lang={lang} labels={quizLabels(lang)} />
          </div>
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
            className="kl-row-link"
          >
            <span>
              <span className="block font-semibold">{t("whereInMuseum", lang)}</span>
              <span className="text-sm text-white/72">{ex.tourScene}, {t("tourCredit", lang)}</span>
            </span>
            <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-white/70" />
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
      <dl className="divide-y divide-white/12 text-sm">
        {era && <Row label={t("era", lang)} value={era} />}
        {ex.inventoryNo && <Row label={t("inventory", lang)} value={ex.inventoryNo} />}
        {text.source && (
          <Row
            label={t("textSource", lang)}
            value={
              <a href={text.source} target="_blank" rel="noopener" className="kl-link">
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
                <a href={ex.photoSource} target="_blank" rel="noopener" className="kl-link">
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

  const hasJourney = Boolean(loadJourneys(undefined, undefined, () => {})[ex.id]);

  return (
    <main lang={text.lang} className="kl kl-card flex-1 pb-44">
      {/* Ambient: the exhibit photo, blurred, behind everything (as in the kiosk gallery) */}
      <div aria-hidden className="kl-ambient">
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" />
        )}
      </div>

      <header className="kl-topbar kl-topbar--sticky">
        <Link href={`/?lang=${lang}`} aria-label={t("allExhibits", lang)} title={t("allExhibits", lang)} className="kl-icon-btn">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div className="flex items-center gap-2">
          <GestureToggle lang={lang} />
          <TextSizeControl
            label={t("textSize", lang)}
            names={{ m: t("textSizeM", lang), l: t("textSizeL", lang), xl: t("textSizeXl", lang) }}
          />
          <LangSwitcher lang={lang} basePath={`/e/${ex.id}`} dark />
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 pt-2 sm:px-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12 lg:pt-6">
        {/* Hero: photo, title, era and the big actions */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <figure className="kl-photo">
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={text.name} fetchPriority="high" />
            )}
          </figure>
          <div className="mt-6">
            {era && <p className="kl-era">{era}</p>}
            <h1 className="kl-title mt-3">{text.name}</h1>
          </div>
          <CardHint text={t("cardHint", lang)} ok={t("cardHintOk", lang)} />
          <div className="kl-actions mt-4">
            <div className="kl-actions__listen">
              <ListenChip listen={t("listen", lang)} pause={t("pause", lang)} />
            </div>
            <AskQuizActions ask={t("askGuide", lang)} quiz={t("quizAction", lang)} soon={t("guideSoon", lang)} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <EssentialsButton label={t("essentials30", lang)} />
            {getLivePortrait(ex.id) && (
              <Link href={`/live/${ex.id}?lang=${lang}`} className="kl-chip">
                <Sparkles className="h-4 w-4 text-[#e9c77a]" aria-hidden />
                {t("liveOpen", lang)}
              </Link>
            )}
            {hasJourney && (
              <Link href={`/kiosk?exhibit=${ex.id}&view=journey&lang=${lang}`} className="kl-chip">
                <History className="h-4 w-4 text-[#e9c77a]" aria-hidden />
                {t("journeyOpen", lang)}
              </Link>
            )}
          </div>
        </div>

        {/* Content: glass panel with a segmented control */}
        <section className="kl-panel p-4 sm:p-7">
          <ExhibitTabs tabs={tabs} />
        </section>
      </div>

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
      <dt className="text-white/65">{label}</dt>
      <dd className="text-right font-medium text-white">{value}</dd>
    </div>
  );
}

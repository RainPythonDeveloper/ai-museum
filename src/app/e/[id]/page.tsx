import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ExpandableText } from "@/components/exhibit/ExpandableText";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { getDb } from "@/lib/db/app-db";
import { getExhibit } from "@/lib/exhibits/repository";
import { displayName, eraFor, textFor, tourUrl } from "@/lib/exhibits/view";
import { LANG_NAME, t } from "@/lib/i18n/dictionary";
import { pickLang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

export async function generateMetadata(props: PageProps<"/e/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const ex = getExhibit(getDb(), id);
  const name = ex ? displayName(ex) : null;
  return { title: name ? `${name} · AI Museum` : "AI Museum" };
}

// The visitor card that every QR code opens. Server-rendered, no app install, mobile-first.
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

  return (
    <main lang={text.lang} className="mx-auto w-full max-w-2xl flex-1 bg-sand pb-16">
      {/* Hero: full-bleed photo with title on top */}
      <header className="relative">
        <div className="relative aspect-[4/5] max-h-[72vh] w-full overflow-hidden bg-lapis-deep sm:aspect-[4/3]">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={text.name} className="h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/75" />
        </div>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
          <Link href={`/?lang=${lang}`} className="rounded-full bg-black/35 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
            ← {t("allExhibits", lang)}
          </Link>
          <LangSwitcher lang={lang} basePath={`/e/${ex.id}`} dark />
        </div>
        <div className="absolute inset-x-0 bottom-0 p-5 pb-9 text-white">
          {era && <span className="mb-2 inline-block rounded-full bg-gold/90 px-3 py-1 text-xs font-semibold tracking-wide">{era}</span>}
          <h1 className="font-serif text-3xl leading-tight font-semibold sm:text-4xl">{text.name}</h1>
        </div>
      </header>

      {/* Content sheet overlapping the hero */}
      <section className="relative -mt-5 rounded-t-3xl bg-sand px-5 pt-6">
        <div className="ornament-band mb-6 h-4 w-full opacity-70" aria-hidden />

        {isFallback && (
          <p className="mb-4 rounded-xl bg-gold-soft px-4 py-3 text-sm text-ink">
            {t("fallbackNote", lang)} <b>{LANG_NAME[text.lang][lang]}</b>
          </p>
        )}
        {text.origin === "machine_translation" && !text.verified && (
          <p className="mb-4 rounded-xl bg-turquoise-soft px-4 py-3 text-sm text-ink">{t("machineNote", lang)}</p>
        )}

        <h2 className="mb-3 text-xs font-bold tracking-[0.18em] text-turquoise uppercase">{t("story", lang)}</h2>
        <ExpandableText key={`${ex.id}-${text.lang}`} text={text.description} more={t("readMore", lang)} less={t("readLess", lang)} />

        {/* FEATURE SLOTS: each feature replaces only its own marker line (unchanged lines between them avoid merge conflicts) */}
        {/* slot:voice */}

        {/* slot:guide */}

        {/* slot:media */}

        {/* slot:quiz */}
        {/* END FEATURE SLOTS */}

        {tour && (
          <a
            href={tour}
            target="_blank"
            rel="noopener"
            className="mt-8 flex items-center justify-between rounded-2xl bg-lapis px-5 py-4 text-white shadow-md transition hover:bg-lapis-deep"
          >
            <span>
              <span className="block font-semibold">{t("whereInMuseum", lang)}</span>
              <span className="text-sm text-white/75">{ex.tourScene} · {t("tourCredit", lang)}</span>
            </span>
            <span aria-hidden className="text-2xl">↗</span>
          </a>
        )}

        <h2 className="mt-10 mb-3 text-xs font-bold tracking-[0.18em] text-turquoise uppercase">{t("details", lang)}</h2>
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
      </section>
    </main>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

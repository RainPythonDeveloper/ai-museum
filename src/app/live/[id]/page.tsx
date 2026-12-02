import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { LivePortrait, type LivePortraitLabels } from "@/components/live/LivePortrait";
import { LangSwitcher } from "@/components/i18n/LangSwitcher";
import { t } from "@/lib/i18n/dictionary";
import { pickLang } from "@/lib/i18n/locales";
import { getLivePortrait } from "@/lib/live/portraits";

export async function generateMetadata(props: PageProps<"/live/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const p = getLivePortrait(id);
  return { title: p ? `${p.name.en} · Live portrait · AI Museum` : "AI Museum" };
}

// Brief 3.4 "AI-generated historical reconstructions": a painted portrait over an AI reconstruction
// that the visitor uncovers with a brush. Light, airy layout after the Spline "Drag to reveal" demo:
// one big image, thin uppercase labels, a circular badge and a glass bar with the name and the AI label.
export default async function LivePortraitPage(props: PageProps<"/live/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const portrait = getLivePortrait(id);
  if (!portrait) notFound();
  const name = portrait.name[lang];
  const era = portrait.era?.[lang];

  const labels: LivePortraitLabels = {
    dragToReveal: t("liveDragToReveal", lang),
    hint: t("liveHint", lang),
    healNote: t("liveHealNote", lang),
    show: t("liveShow", lang),
    hide: t("liveHide", lang),
    painting: t("livePainting", lang),
    reconstruction: t("liveReconstruction", lang),
    slider: t("liveSlider", lang),
    imageAlt: `${name}: ${t("livePainting", lang)} / ${t("liveAiLabel", lang)}`,
  };

  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-sand">
      {/* Oversized name behind the portrait, like a museum poster. */}
      <p
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-serif text-[22vw] leading-none whitespace-nowrap text-sand-2 select-none md:text-[15vw]"
      >
        {name}
      </p>

      <header className="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 text-[11px] tracking-[0.28em] text-ink-soft uppercase md:px-10 md:pt-6">
        <Link href={`/?lang=${lang}`} className="transition hover:text-lapis">
          ← {t("museum", lang)}
        </Link>
        <span className="hidden md:inline">{t("liveEyebrow", lang)}</span>
        <LangSwitcher lang={lang} basePath={`/live/${portrait.id}`} />
      </header>

      <LivePortrait portrait={portrait} labels={labels}>
        <p className="text-[10px] tracking-[0.28em] text-ink-soft uppercase md:hidden">{t("liveEyebrow", lang)}</p>
        <h1 className="font-serif text-2xl leading-tight text-lapis-deep md:text-3xl">
          {name}
          {era && <span className="ml-3 align-middle font-sans text-sm tracking-[0.2em] text-ink-soft">{era}</span>}
        </h1>
        <p className="mt-1 flex items-center gap-2 text-xs text-ink">
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
          <strong className="font-semibold">{t("liveAiLabel", lang)}</strong>
        </p>
        <p className="mt-1 line-clamp-2 text-[10px] text-ink-soft md:text-[11px]">
          {portrait.painting.credit[lang]} · {portrait.reconstruction.credit[lang]}
        </p>
      </LivePortrait>
    </main>
  );
}

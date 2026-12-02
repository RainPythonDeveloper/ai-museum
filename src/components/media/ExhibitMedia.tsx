import { MODEL_CREDITS } from "@/components/media/model-credits";
import { ModelViewer } from "@/components/media/ModelViewer";
import { TourEmbed } from "@/components/media/TourEmbed";
import type { Exhibit } from "@/lib/exhibits/types";
import { t } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";

/** Media tab body (slot:media): the 3D model with its credit, then the embedded 360° tour. */
export function ExhibitMedia({
  exhibit,
  name,
  lang,
  tour,
}: {
  exhibit: Exhibit;
  name: string;
  lang: Lang;
  tour: string | null;
}) {
  const model = mediaUrl(exhibit.model);
  const credit = MODEL_CREDITS[exhibit.id];
  return (
    <>
      {model && (
        <figure className={tour ? "mt-6" : undefined}>
          <h2 className="mb-3 text-lg font-semibold text-ink">
            {t("model3dTitle", lang)}
          </h2>
          <ModelViewer
            src={model}
            iosSrc={mediaUrl(exhibit.modelIos)}
            alt={credit?.caption[lang] ?? name}
            arLabel={t("model3dAr", lang)}
          />
          <p className="mt-2 text-xs text-ink-soft">{t("model3dHint", lang)}</p>
          {credit && (
            <figcaption className="mt-3 rounded-xl bg-[#e9c77a]/10 px-4 py-3 text-sm text-ink ring-1 ring-[#e9c77a]/25">
              <p>{credit.caption[lang]}</p>
              <p className="mt-1 text-xs text-ink-soft">
                {t("model3dCredit", lang)}:{" "}
                <a
                  href={credit.source}
                  target="_blank"
                  rel="noopener"
                  className="underline underline-offset-2"
                >
                  {credit.author}
                </a>{" "}
                ·{" "}
                <a
                  href={credit.licenseUrl}
                  target="_blank"
                  rel="noopener license"
                  className="underline underline-offset-2"
                >
                  {credit.license}
                </a>
              </p>
            </figcaption>
          )}
        </figure>
      )}
      {tour && (
        <TourEmbed
          url={tour}
          title={t("tourEmbedTitle", lang)}
          loadLabel={t("tourEmbedLoad", lang)}
          note={t("tourEmbedNote", lang)}
          credit="© Mir3d.kz"
        />
      )}
    </>
  );
}

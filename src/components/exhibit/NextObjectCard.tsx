import Link from "next/link";
import type { Lang } from "@/lib/i18n/locales";

/** End-of-story link to the next exhibit in collection order: photo, name and era only. */
export function NextObjectCard({
  href,
  label,
  name,
  nameLang,
  era,
  photo,
}: {
  href: string;
  label: string;
  name: string;
  nameLang: Lang;
  era: string | null;
  photo: string | null;
}) {
  return (
    <Link href={href} className="card-next group" data-next-object>
      <div className="card-next__media">
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" className="card-next__img" />
        )}
        <div className="card-next__shade" aria-hidden />
      </div>
      <div className="card-next__body">
        <p className="card-next__kicker">{label}</p>
        <p lang={nameLang} className="card-next__name">{name}</p>
        {era && <p className="card-next__era">{era}</p>}
      </div>
      <span className="card-next__arrow" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </Link>
  );
}

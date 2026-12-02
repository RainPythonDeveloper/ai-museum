import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteExhibitButton } from "@/components/admin/DeleteExhibitButton";
import { KazakhQrLabel } from "@/components/qr/KazakhQrLabel";
import { getDb } from "@/lib/db/app-db";
import { getExhibit } from "@/lib/exhibits/repository";
import { displayName } from "@/lib/exhibits/view";
import { exhibitUrl } from "@/lib/qr/exhibit-url";
import { publicBaseUrl } from "@/lib/qr/public-base-url";

export default async function AdminExhibit(props: PageProps<"/admin/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const ex = getExhibit(getDb(), id);
  if (!ex) notFound();
  const name = displayName(ex);
  const url = exhibitUrl(ex.id, await publicBaseUrl());
  const isLocal = /localhost|127\.0\.0\.1/.test(url);

  return (
    <main className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section>
        {sp.created && (
          <p className="no-print mb-5 rounded-xl bg-turquoise-soft px-4 py-3 text-sm">
            ✓ Экспонат сохранён. Карточка и QR-код созданы автоматически.
          </p>
        )}
        <KazakhQrLabel url={url} title={name ?? ex.id} subtitle={ex.inventoryNo ? `Инв. № ${ex.inventoryNo}` : null} fileName={`qr-${ex.id}`} />
      </section>
      <section className="no-print">
        <h1 className="font-serif text-3xl font-semibold">{name}</h1>
        <p className="mt-2 font-mono text-sm text-ink-soft">{ex.id}</p>
        <div className="mt-6 space-y-3 text-sm">
          <p>
            QR ведёт на:{" "}
            <a href={url} className="font-mono break-all text-turquoise underline underline-offset-2">
              {url}
            </a>
          </p>
          {isLocal && (
            <p className="rounded-xl bg-gold-soft px-4 py-3">
              Адрес указывает на <b>localhost</b>, телефон его не откроет. Укажите в <code>.env</code>{" "}
              <code>PUBLIC_BASE_URL=http://&lt;IP компьютера&gt;:3000</code> или откройте админку по IP-адресу компьютера.
            </p>
          )}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/e/${ex.id}`} className="rounded-xl bg-lapis px-5 py-3 text-sm font-semibold text-white hover:bg-lapis-deep">
            Открыть карточку
          </Link>
          <Link href="/admin" className="rounded-xl border border-sand-2 bg-white px-5 py-3 text-sm font-semibold">
            Все экспонаты
          </Link>
          <DeleteExhibitButton id={ex.id} />
        </div>
      </section>
    </main>
  );
}

import { NewExhibitForm } from "@/components/admin/NewExhibitForm";

export default function NewExhibitPage() {
  return (
    <main className="mx-auto max-w-xl">
      <h1 className="font-serif text-3xl font-semibold">Новый экспонат</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Фото, название и описание — этого достаточно. После сохранения карточка для посетителей и QR-этикетка создаются автоматически.
        Гид будет рассказывать <b>только</b> то, что написано в описании.
      </p>
      <NewExhibitForm />
    </main>
  );
}

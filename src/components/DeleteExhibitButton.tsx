"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteExhibitButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        if (!confirm("Удалить экспонат вместе с фото и QR? Это нельзя отменить.")) return;
        setBusy(true);
        const res = await fetch(`/api/exhibits/${id}`, { method: "DELETE" });
        if (res.ok) router.push("/admin");
        else {
          setBusy(false);
          alert("Не удалось удалить экспонат");
        }
      }}
      className="rounded-xl px-5 py-3 text-sm font-semibold text-danger hover:bg-red-50 disabled:opacity-50"
    >
      Удалить
    </button>
  );
}

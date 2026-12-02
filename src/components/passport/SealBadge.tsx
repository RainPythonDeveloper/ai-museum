"use client";
import { hasStamp } from "@/lib/passport/state";
import { Seal } from "./Seal";
import { usePassport } from "./passport-store";

/** Collected seal pinned to a collection card; invisible (and silent) until that exhibit is stamped. */
export function SealBadge({ id, label }: { id: string; label: string }) {
  const { ready, state } = usePassport();
  const on = ready && hasStamp(state, id);
  return (
    <span className="pp-badge" data-on={on}>
      <Seal id={id} inked={on} className="h-full w-full" />
      {on && <span className="sr-only">{label}</span>}
    </span>
  );
}

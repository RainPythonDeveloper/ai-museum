/**
 * "Next object" at the end of a visitor card: the next exhibit in collection order, wrapping
 * around to the first. Pure and order-preserving; the caller passes the published list in the
 * order the home page shows it (listExhibits). No distances or routes: we do not know them.
 */
export function nextExhibit<T extends { id: string }>(ordered: readonly T[], currentId: string): T | null {
  const at = ordered.findIndex((ex) => ex.id === currentId);
  if (at === -1 || ordered.length < 2) return null;
  return ordered[(at + 1) % ordered.length];
}

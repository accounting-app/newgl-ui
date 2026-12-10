export type SavedReport<S = unknown> = { id: string; name: string; reportType: string; savedAt: string; state: S };

/** Adds a saved report, or replaces the one of the same type and name (saving again under a name updates it). */
export function saveReport<S>(list: SavedReport<S>[], entry: Omit<SavedReport<S>, "id" | "savedAt">, id: string, now: string): SavedReport<S>[] {
  const name = entry.name.trim();
  const same = list.find((r) => r.reportType === entry.reportType && r.name.toLowerCase() === name.toLowerCase());
  const next: SavedReport<S> = { ...entry, name, id: same?.id ?? id, savedAt: now };
  return same ? list.map((r) => (r.id === same.id ? next : r)) : [...list, next];
}

export const removeReport = <S,>(list: SavedReport<S>[], id: string) => list.filter((r) => r.id !== id);

export const reportsOfType = <S,>(list: SavedReport<S>[], reportType: string) =>
  list.filter((r) => r.reportType === reportType).sort((a, b) => a.name.localeCompare(b.name));

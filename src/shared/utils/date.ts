export function nowIso(): string {
  return new Date().toISOString();
}

/** Today in the user's own time zone (UTC would give tomorrow's date in the evening). */
export function todayIsoDate(): string {
  return localTodayIso();
}

/** "2026-10-01" -> "10/01/2026", as QuickBooks lists show dates. Anything else is returned unchanged. */
export function formatUsDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : isoDate;
}

/** Today's date in the user's own time zone, as YYYY-MM-DD. */
export function localTodayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

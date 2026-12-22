// QuickBooks' date keys, typed in a date field: T today, W/K first/last day of the week, M/H first/last day of the month,
// Y/R first/last day of the year, + or = the next day, - the previous day. Pressing a start key while already on that
// start (or an end key while already on that end) steps a whole period: M again goes to the first of the previous month,
// H again to the end of the next month. Weeks start on Sunday. Dates are YYYY-MM-DD.

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (text: string) => { const [y, m, d] = text.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const at = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

export const DATE_KEYS = ["t", "w", "k", "m", "h", "y", "r", "+", "=", "-"] as const;

/** The new date for a key, or null when the key isn't a date key. `current` is the field's date (or "" when empty). */
export function applyDateKey(key: string, current: string, today: string): string | null {
  const k = key.toLowerCase();
  if (!(DATE_KEYS as readonly string[]).includes(k)) return null;
  if (k === "t") return today;
  const from = parse(/^\d{4}-\d{2}-\d{2}$/.test(current) ? current : today);
  const y = from.getUTCFullYear(), m = from.getUTCMonth(), d = from.getUTCDate(), dow = from.getUTCDay();
  if (k === "+" || k === "=") return iso(at(y, m, d + 1));
  if (k === "-") return iso(at(y, m, d - 1));
  if (k === "w") return iso(at(y, m, d - dow - (dow === 0 ? 7 : 0)));
  if (k === "k") return iso(at(y, m, d + (6 - dow) + (dow === 6 ? 7 : 0)));
  if (k === "m") return iso(d === 1 ? at(y, m - 1, 1) : at(y, m, 1));
  if (k === "h") { const last = at(y, m + 1, 0); return iso(d === last.getUTCDate() ? at(y, m + 2, 0) : last); }
  if (k === "y") return iso(m === 0 && d === 1 ? at(y - 1, 0, 1) : at(y, 0, 1));
  return iso(m === 11 && d === 31 ? at(y + 1, 11, 31) : at(y, 11, 31)); // r
}

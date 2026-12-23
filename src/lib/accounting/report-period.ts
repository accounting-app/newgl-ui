// RIGHTTOOL #264 Period Stepper ( Previous / Next Period)
// Stepping a report's date range with « and » (RightTool's period stepper): by the unit of the period chosen,
// or, for a custom range, by whole months/quarters/years when the range is exactly one, else by its own length.

export type StepUnit = "day" | "week" | "month" | "quarter" | "year";
export const UNIT_LABEL: Record<StepUnit, string> = { day: "Day", week: "Week", month: "Month", quarter: "Quarter", year: "Year" };

const PRESET_UNIT: Record<string, StepUnit> = {
  today: "day", yesterday: "day", this_week: "week", last_week: "week", this_month: "month", last_month: "month",
  this_quarter: "quarter", last_quarter: "quarter", this_year: "year", last_year: "year", this_year_to_date: "year"
};

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const iso = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);
const lastOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const pad = (n: number) => String(n).padStart(2, "0");

/** The unit a range steps by: the preset's, or a whole month / quarter / year / week if the dates are exactly that. */
export function stepUnit(period: string, from: string, to: string): StepUnit | null {
  if (PRESET_UNIT[period]) return PRESET_UNIT[period];
  if (!from || !to) return null;
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (fd !== 1 || td !== lastOfMonth(ty, tm - 1)) return day(to) - day(from) === 6 ? "week" : null;
  const months = (ty - fy) * 12 + (tm - fm) + 1;
  if (months === 1) return "month";
  if (months === 3 && (fm - 1) % 3 === 0) return "quarter";
  if (months === 12 && fm === 1) return "year";
  return null;
}

function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  return `${ny}-${pad(nm + 1)}-${pad(Math.min(d, lastOfMonth(ny, nm)))}`;
}

export function stepRange(from: string, to: string, period: string, delta: number): { from: string; to: string } {
  const unit = stepUnit(period, from, to);
  if (!unit) {
    const length = Math.max(1, day(to) - day(from) + 1);
    return { from: iso(day(from) + delta * length), to: iso(day(to) + delta * length) };
  }
  if (unit === "day" || unit === "week") {
    const n = unit === "day" ? 1 : 7;
    return { from: iso(day(from) + delta * n), to: iso(day(to) + delta * n) };
  }
  const months = unit === "month" ? 1 : unit === "quarter" ? 3 : 12;
  // "Year to date" steps to the same stretch of the other year; whole periods move by their whole length.
  const newFrom = addMonths(from, delta * months);
  const [ty, tm] = to.split("-").map(Number);
  const target = ty * 12 + (tm - 1) + delta * months;
  const newTo = `${Math.floor(target / 12)}-${pad((target % 12) + 1)}-${pad(Math.min(Number(to.slice(8, 10)), lastOfMonth(Math.floor(target / 12), target % 12)))}`;
  return { from: newFrom, to: newTo };
}

/**
 * Stepping remembers the period you started from ("This year to date"), so « and » keep moving by a year even though
 * the dates become a custom range after the first step. The memory only counts while the dates are the ones the last
 * step produced; if you type other dates it is ignored.
 */
export type StepMemory = { period: string; from: string; to: string } | null;
export function stepRangeWithMemory(from: string, to: string, period: string, delta: number, memory: StepMemory): { from: string; to: string; memory: StepMemory } {
  const base = period === "custom" && memory && memory.from === from && memory.to === to ? memory.period : period;
  const next = stepRange(from, to, base, delta);
  return { ...next, memory: base === "custom" ? null : { period: base, from: next.from, to: next.to } };
}

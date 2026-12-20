"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, Filter, Info, MoreVertical } from "lucide-react";
import { DropdownMenu, type DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SPEND_PERIOD_LABELS,
  change,
  groupTotals,
  inRange,
  monthlyComparison,
  niceMax,
  periodRange,
  periodTitle,
  previousRange,
  total,
  type SpendEntry,
  type SpendPeriod
} from "@/lib/expenses/spend";

const CURRENT_COLOR = "#00866e";
const PREVIOUS_COLOR = "#00c040";
const SLICE_COLORS = [PREVIOUS_COLOR, CURRENT_COLOR, "#0077c5", "#8f6cd8", "#ff8000", "#8d9096"];
const TRANSACTIONS_HREF = "/all-apps/expenses-bills/expense-transactions";

const CHART_PERIODS: SpendPeriod[] = ["this-month", "this-quarter", "this-year", "last-month", "last-quarter", "last-year"];
const INSIGHT_PERIODS: SpendPeriod[] = ["last-30", "this-month", "this-quarter", "this-year"];

const PERIOD_AGO: Record<SpendPeriod, string> = {
  "last-30": "from last 30 days",
  "this-month": "from this time last month",
  "this-quarter": "from this time last quarter",
  "this-year": "from this time last year",
  "last-month": "from the month before",
  "last-quarter": "from the quarter before",
  "last-year": "from the year before"
};

function money(value: number, cents = false): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
}

type SpendWidgetProps = { entries: SpendEntry[]; loading: boolean; today: string; onHide: () => void; onCustomize: () => void };

function Picker<T extends string>({ value, options, labels, onChange, className = "text-sm" }: { value: T; options: T[]; labels: Record<T, string>; onChange: (next: T) => void; className?: string }) {
  const items: DropdownMenuItem[] = options.map((option) => ({ label: labels[option], onSelect: () => onChange(option) }));
  return (
    <DropdownMenu
      items={items}
      trigger={(props) => (
        <button type="button" {...props} className={`inline-flex items-center gap-2 text-[var(--color-text-global)] ${className}`}>
          {labels[value]}
          <ChevronDown className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
        </button>
      )}
    />
  );
}

function Heading({ title, period, options, onPeriod }: { title: string; period: SpendPeriod; options: SpendPeriod[]; onPeriod: (next: SpendPeriod) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <p className="text-sm font-semibold uppercase text-[var(--color-text-global)]">{title}</p>
      <Picker value={period} options={options} labels={SPEND_PERIOD_LABELS} onChange={onPeriod} />
    </div>
  );
}

function Summary({ entries, period, today }: { entries: SpendEntry[]; period: SpendPeriod; today: string }) {
  const current = total(inRange(entries, periodRange(period, today)));
  const moved = change(current, total(inRange(entries, previousRange(period, today))));
  const Arrow = moved?.up ? ArrowUp : ArrowDown;
  return (
    <div className="mt-2">
      <p className="text-sm text-[var(--color-text-primary)]">Spending for {periodTitle(period, today)}</p>
      <p className="mt-1 flex items-center gap-2 text-[28px] font-semibold leading-tight text-[var(--color-text-global)]">
        {money(current)}
        <span title="Posted expense transactions in this period, net of refunds and credits">
          <Info className="h-4 w-4 text-[var(--color-link-action)]" aria-hidden="true" />
        </span>
      </p>
      {moved ? (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--color-text-primary)]">
          <Arrow className="h-4 w-4 text-[var(--color-positive)]" aria-hidden="true" />
          <span className="font-semibold text-[var(--color-positive)]">
            {moved.up ? "Up" : "Down"} {moved.percent}%
          </span>
          {PERIOD_AGO[period]}
        </p>
      ) : null}
    </div>
  );
}

function Footer({ onHide, onCustomize }: { onHide: () => void; onCustomize: () => void }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <Link href={TRANSACTIONS_HREF} className="text-sm text-[var(--color-link-action)] hover:underline">
        View expense transactions
      </Link>
      <DropdownMenu
        items={[
          { label: "Customize dashboard", onSelect: onCustomize },
          { label: "Hide widget", onSelect: onHide }
        ]}
        trigger={(props) => (
          <button type="button" {...props} aria-label="More options" className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]">
            <MoreVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      />
    </div>
  );
}

function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />;
}

export function SpendOverTimeWidget({ entries, loading, today, onHide, onCustomize }: SpendWidgetProps) {
  const [period, setPeriod] = useState<SpendPeriod>("this-quarter");
  const [hovered, setHovered] = useState<string | null>(null);
  const months = monthlyComparison(entries, period, today);
  const max = niceMax(Math.max(...months.flatMap((m) => [m.current, m.previous]), 0));
  const year = months[months.length - 1].year;
  const height = (value: number) => `${value > 0 ? Math.max((value / max) * 100, 2) : 1}%`;

  return (
    <>
      <Heading title="Spend over time" period={period} options={CHART_PERIODS} onPeriod={setPeriod} />
      {loading ? (
        <Skeleton className="mt-3 h-52 w-full rounded" />
      ) : (
        <>
          <Summary entries={entries} period={period} today={today} />
          <div className="mt-5 flex gap-3">
            <div className="flex h-[104px] flex-col justify-between text-right text-xs text-[var(--color-icon-secondary)]">
              {[max, max / 2, 0].map((tick) => (
                <span key={tick} className="-my-2 leading-4">
                  {tick.toLocaleString("en-US")}
                </span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div className="relative h-[104px]">
                {[0, 50, 100].map((line) => (
                  <span key={line} className="absolute inset-x-0 border-t border-[var(--color-divider-tertiary)]" style={{ top: `${line}%` }} aria-hidden="true" />
                ))}
                <div className="absolute inset-0 flex items-end">
                  {months.map((month) => (
                    <div
                      key={month.key}
                      className="relative flex h-full flex-1 items-end justify-center gap-[8%]"
                      tabIndex={0}
                      aria-label={`${month.name}: ${money(month.previous)} in ${month.year - 1}, ${money(month.current)} in ${month.year}`}
                      onMouseEnter={() => setHovered(month.key)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(month.key)}
                      onBlur={() => setHovered(null)}
                    >
                      <span className="w-[33%] max-w-[120px]" style={{ height: height(month.previous), backgroundColor: PREVIOUS_COLOR }} />
                      <span className="w-[33%] max-w-[120px]" style={{ height: height(month.current), backgroundColor: CURRENT_COLOR }} />
                      {hovered === month.key ? (
                        <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#21262a] px-4 py-3 text-sm text-white shadow-lg">
                          <p className="mb-2 text-base font-semibold">{money(month.current + month.previous)}</p>
                          {[
                            { year: month.year - 1, value: month.previous, color: PREVIOUS_COLOR },
                            { year: month.year, value: month.current, color: CURRENT_COLOR }
                          ].map((row) => (
                            <p key={row.year} className="mt-1 flex items-center gap-2">
                              <Dot color={row.color} />
                              {row.year}
                              <span className="ml-auto pl-6 font-semibold">{money(row.value)}</span>
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-2 flex text-xs text-[var(--color-icon-secondary)]">
                {months.map((month) => (
                  <span key={month.key} className="flex-1 text-center">
                    {month.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-4 text-sm text-[var(--color-text-primary)]">
            <span className="flex items-center gap-1.5">
              <Dot color={PREVIOUS_COLOR} />
              {year - 1}
            </span>
            <span className="flex items-center gap-1.5">
              <Dot color={CURRENT_COLOR} />
              {year}
            </span>
          </div>
        </>
      )}
      <Footer onHide={onHide} onCustomize={onCustomize} />
    </>
  );
}

function Donut({ slices }: { slices: Array<{ name: string; amount: number }> }) {
  const sum = slices.reduce((all, s) => all + s.amount, 0);
  let offset = 0;
  return (
    <svg viewBox="0 0 42 42" className="h-40 w-40 shrink-0 -rotate-90" role="img" aria-label={slices.map((s) => `${s.name} ${money(s.amount)}`).join(", ")}>
      {slices.map((slice, i) => {
        const size = (slice.amount / sum) * 100;
        const start = offset;
        offset += size;
        // A circle of radius 15.9155 has a circumference of 100, so lengths are percentages.
        return <circle key={slice.name} cx="21" cy="21" r="15.9155" fill="none" stroke={SLICE_COLORS[i]} strokeWidth="9" strokeDasharray={`${size} ${100 - size}`} strokeDashoffset={-start} />;
      })}
      {slices.map((slice, i) => {
        const start = slices.slice(0, i).reduce((all, s) => all + (s.amount / sum) * 100, 0);
        return <circle key={`gap-${slice.name}`} cx="21" cy="21" r="15.9155" fill="none" stroke="var(--color-container-background-primary)" strokeWidth="9.2" strokeDasharray="0.4 99.6" strokeDashoffset={-start} />;
      })}
    </svg>
  );
}

type TopList = "expenses" | "vendors" | "categories";
const TOP_LABELS: Record<TopList, string> = { expenses: "Top expenses", vendors: "Top vendors", categories: "Top categories" };

export function SpendInsightsWidget({ entries, loading, today, onHide, onCustomize }: SpendWidgetProps) {
  const [period, setPeriod] = useState<SpendPeriod>("last-30");
  const [groupBy, setGroupBy] = useState<"payee" | "category">("payee");
  const [topList, setTopList] = useState<TopList>("expenses");

  const now = inRange(entries, periodRange(period, today));
  const before = inRange(entries, previousRange(period, today));
  const groups = groupTotals(now, groupBy);
  const rest = groups.slice(5).reduce((sum, g) => sum + g.amount, 0);
  const slices = rest > 0 ? [...groups.slice(0, 5), { name: "Other", amount: rest }] : groups.slice(0, 5);
  const beforeByName = new Map(groupTotals(before, groupBy).map((g) => [g.name, g.amount]));

  const top =
    topList === "expenses"
      ? now
          .filter((e) => e.amount > 0)
          .sort((a, b) => b.amount - a.amount)
          .map((e) => ({ key: e.id, name: e.payee || "No payee", amount: e.amount }))
      : groupTotals(now, topList === "vendors" ? "payee" : "category").map((g) => ({ key: g.name, name: g.name, amount: g.amount }));

  return (
    <>
      <Heading title="Spend insights" period={period} options={INSIGHT_PERIODS} onPeriod={setPeriod} />
      {loading ? (
        <Skeleton className="mt-3 h-52 w-full rounded" />
      ) : (
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="min-w-0 flex-[3]">
            <div className="flex items-start justify-between gap-3">
              <Summary entries={entries} period={period} today={today} />
              <DropdownMenu
                items={(["payee", "category"] as const).map((key) => ({
                  label: `${groupBy === key ? "✓ " : ""}Group by ${key === "payee" ? "vendor" : "category"}`,
                  onSelect: () => setGroupBy(key)
                }))}
                trigger={(props) => (
                  <button type="button" {...props} aria-label="Filter chart" className="mt-2 rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]">
                    <Filter className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              />
            </div>
            {slices.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--color-text-disabled)]">No spending in this period.</p>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-6">
                <Donut slices={slices} />
                <ul className="min-w-0 space-y-2 text-sm text-[var(--color-text-primary)]">
                  {slices.map((slice, i) => {
                    const moved = slice.name === "Other" ? null : change(slice.amount, beforeByName.get(slice.name) ?? 0);
                    const hadBefore = (beforeByName.get(slice.name) ?? 0) > 0;
                    return (
                      <li key={slice.name}>
                        <p className="flex items-center gap-2">
                          <Dot color={SLICE_COLORS[i]} />
                          <span className="truncate">
                            {slice.name}: {slice.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                          </span>
                        </p>
                        <p className="pl-[18px] text-[var(--color-icon-secondary)]">{moved && hadBefore ? `${moved.up ? "+" : "-"}${moved.percent}%` : "--%"}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
          <div className="min-w-0 flex-[1.2] lg:border-l lg:border-[var(--color-divider-tertiary)] lg:pl-6">
            <Picker value={topList} options={["expenses", "vendors", "categories"]} labels={TOP_LABELS} onChange={setTopList} className="pb-2 pt-3 text-lg" />
            <ul className="border-t border-[var(--color-divider-tertiary)]">
              {top.slice(0, 5).map((row) => (
                <li key={row.key} className="flex justify-between gap-3 border-b border-[var(--color-divider-tertiary)] py-2.5 text-sm text-[var(--color-text-global)]">
                  <span className="truncate">{row.name}</span>
                  <span className="shrink-0 tabular-nums">{money(row.amount, true)}</span>
                </li>
              ))}
              {top.length === 0 ? <li className="py-2.5 text-sm text-[var(--color-text-disabled)]">Nothing to show.</li> : null}
            </ul>
          </div>
        </div>
      )}
      <Footer onHide={onHide} onCustomize={onCustomize} />
    </>
  );
}

"use client";

import { useEffect, useId, useState } from "react";
import { INPUT_BASE_CLASSES } from "@/components/ui/input-field";
import { parseTags } from "@/lib/accounting/tags";
import { listTrackingItems } from "@/lib/services/tracking-lists-service";
import { getServiceContainer } from "@/lib/services/service-container-v2";

/** Tags, class and location values already used on saved transactions: the suggestions the fields offer. */
export function useUsedDetails() {
  const [used, setUsed] = useState<{ tags: string[]; classes: string[]; locations: string[] }>({ tags: [], classes: [], locations: [] });
  useEffect(() => {
    getServiceContainer()
      .transactionService.listTransactions()
      .then((txns) => {
        const tags = new Set<string>();
        const classes = new Set<string>();
        const locations = new Set<string>();
        for (const txn of txns) {
          parseTags(txn.details?.tags).forEach((t) => tags.add(t));
          if (txn.details?.location) locations.add(txn.details.location);
          for (const p of txn.postings) {
            if (p.details?.class) classes.add(p.details.class);
            if (p.details?.location) locations.add(p.details.location);
          }
        }
        setUsed({ tags: [...tags].sort(), classes: [...classes].sort(), locations: [...locations].sort() });
        // The names kept on the Classes and Locations lists are offered too (active ones).
        Promise.all([listTrackingItems("class"), listTrackingItems("location")])
          .then(([cl, lo]) => setUsed((cur) => ({ ...cur, classes: [...new Set([...cur.classes, ...cl.filter((i) => i.active).map((i) => i.name)])].sort(), locations: [...new Set([...cur.locations, ...lo.filter((i) => i.active).map((i) => i.name)])].sort() })))
          .catch(() => undefined);
      })
      .catch(() => undefined);
  }, []);
  return used;
}

const LABEL = "mb-1 block text-sm text-[var(--color-text-primary)]";

/** A text box with suggestions from what the company has used before. Values are typed freely, so a new one is just typed. */
export function SuggestField({ label, value, onChange, suggestions, placeholder, id }: { label: string; value: string; onChange: (value: string) => void; suggestions: string[]; placeholder?: string; id: string }) {
  const listId = useId();
  return (
    <div>
      <label className={LABEL} htmlFor={id}>{label}</label>
      <input id={id} list={listId} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={`${INPUT_BASE_CLASSES} h-10 w-full rounded px-3 text-sm`} />
      <datalist id={listId}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

/** Tags: type them with commas between, or click one used before. */
export function TagsInput({ value, onChange, suggestions, id }: { value: string; onChange: (value: string) => void; suggestions: string[]; id: string }) {
  const current = parseTags(value);
  const offered = suggestions.filter((s) => !current.some((c) => c.toLowerCase() === s.toLowerCase())).slice(0, 8);
  return (
    <div>
      <label className={LABEL} htmlFor={id}>Tags</label>
      <input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder="Separate tags with commas" className={`${INPUT_BASE_CLASSES} h-10 w-full rounded px-3 text-sm`} />
      {offered.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {offered.map((tag) => (
            <button key={tag} type="button" onClick={() => onChange([...current, tag].join(", "))} className="rounded-full border border-[var(--color-divider-tertiary)] px-2 py-0.5 text-xs hover:bg-[var(--color-action-passive-subtle-hover)]">+ {tag}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

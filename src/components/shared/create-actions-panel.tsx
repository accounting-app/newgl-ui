"use client";

import { useEffect, useRef, useState } from "react";
import { GripVertical, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type CreateActionItem = { id: string; label: string; disabled?: boolean };
export type CreateActionGroup = { title: string; actions: CreateActionItem[] };

const MAX_FAVORITES = 10;

function ActionName({ action, onRun }: { action: CreateActionItem; onRun?: (id: string) => void }) {
  if (!onRun || action.disabled) return <span className={action.disabled ? "opacity-60" : undefined}>{action.label}</span>;
  return <button type="button" onClick={() => onRun(action.id)} className="text-left hover:underline">{action.label}</button>;
}

/**
 * The "Create actions" side panel QuickBooks opens from "Show all": search, a Favorites list that can be
 * reordered, and every action grouped by area with a star to pin it. Shared by the Sales and Expenses overviews.
 */
export function CreateActionsPanel({
  groups,
  favoriteIds,
  onSave,
  onClose,
  onRun
}: {
  groups: CreateActionGroup[];
  favoriteIds: string[];
  onSave: (next: string[]) => void;
  onClose: () => void;
  /** Clicking an action's name runs it (and closes the panel); the star still pins it. */
  onRun?: (id: string) => void;
}) {
  const [draft, setDraft] = useState<string[]>(favoriteIds);
  const [search, setSearch] = useState("");
  const dragIndex = useRef<number | null>(null);
  const changed = draft.join("|") !== favoriteIds.join("|");
  const all = groups.flatMap((g) => g.actions);
  const byId = (id: string) => all.find((a) => a.id === id);
  const query = search.trim().toLowerCase();
  const matches = (a: CreateActionItem) => query === "" || a.label.toLowerCase().includes(query);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function toggle(id: string) {
    setDraft((current) => (current.includes(id) ? current.filter((x) => x !== id) : current.length >= MAX_FAVORITES ? current : [...current, id]));
  }

  function move(from: number, to: number) {
    setDraft((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  const favorites = draft.map((id, index) => ({ action: byId(id), index })).filter((e): e is { action: CreateActionItem; index: number } => e.action !== undefined && matches(e.action));

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div role="dialog" aria-label="Create actions" className="relative flex h-full w-[580px] max-w-full flex-col bg-[var(--color-container-background-primary)] shadow-xl">
        <div className="relative flex items-center justify-center px-12 py-5">
          <h2 className="text-lg text-[var(--color-text-global)]">Create actions</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-6 top-1/2 -translate-y-1/2 text-[var(--color-text-global)]">
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6">
          <div className="relative mb-6 mt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--color-icon-secondary)]" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all create actions"
              aria-label="Search all create actions"
              className="h-12 w-full rounded border border-[var(--color-text-global)] bg-transparent pl-11 pr-10 text-base text-[var(--color-text-global)] outline-none"
            />
            {search ? (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-global)]">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <p className="mb-3 text-base text-[var(--color-text-primary)]">Choose your favorites. If you don&apos;t customize, your top actions will change as we learn more about you.</p>
          <p className="mb-6 text-base text-[var(--color-text-primary)]">Select up to {MAX_FAVORITES}:</p>

          <p className="mb-3 text-base font-semibold text-[var(--color-text-global)]">Favorites</p>
          <div className="mb-6 border-b border-[var(--color-divider-tertiary)] pb-4">
            {draft.length === 0 ? <p className="py-2 text-base text-[var(--color-text-disabled)]">No favorites yet. Star an action below to pin it here.</p> : null}
            {favorites.map(({ action, index }) => (
              <div
                key={action.id}
                draggable
                onDragStart={() => {
                  dragIndex.current = index;
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex.current !== null && dragIndex.current !== index) move(dragIndex.current, index);
                  dragIndex.current = null;
                }}
                className="flex items-center gap-3 py-2.5 text-base text-[var(--color-text-global)]"
              >
                <GripVertical className="h-5 w-5 shrink-0 cursor-grab text-[var(--color-text-global)]" aria-hidden="true" />
                <button type="button" onClick={() => toggle(action.id)} aria-label={`Remove ${action.label} from favorites`}>
                  <Star className="h-6 w-6 fill-[#0b6f5a] text-[#0b6f5a]" aria-hidden="true" />
                </button>
                <ActionName action={action} onRun={onRun} />
              </div>
            ))}
          </div>

          {groups.map((group) => {
            const visible = group.actions.filter(matches);
            if (visible.length === 0) return null;
            return (
              <div key={group.title} className="mb-4 border-b border-[var(--color-divider-tertiary)] pb-4 last:border-b-0">
                <p className="mb-3 text-base font-semibold text-[var(--color-text-global)]">{group.title}</p>
                {visible.map((action) => {
                  const pinned = draft.includes(action.id);
                  return (
                    <div key={action.id} className="flex items-center gap-3 py-2.5 pl-8 text-base text-[var(--color-text-global)]">
                      <button
                        type="button"
                        onClick={() => toggle(action.id)}
                        disabled={!pinned && draft.length >= MAX_FAVORITES}
                        aria-label={pinned ? `Remove ${action.label} from favorites` : `Add ${action.label} to favorites`}
                        className="disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Star className={pinned ? "h-6 w-6 fill-[#0b6f5a] text-[#0b6f5a]" : "h-6 w-6 text-[var(--color-text-primary)]"} aria-hidden="true" />
                      </button>
                      <ActionName action={action} onRun={onRun} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] px-6 py-4">
          <Button variant="ghost" className="!text-base !text-[var(--color-text-global)]" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!changed} onClick={() => onSave(draft)}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

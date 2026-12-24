"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Pencil, Plus, SlidersHorizontal } from "lucide-react";

import { toAppPath } from "@/lib/bookmarks/paths";
import { pageName } from "@/lib/bookmarks/pages";
import { addBookmark, removeBookmark, updateBookmark, useBookmarkState } from "@/lib/bookmarks/store";
import type { Bookmark } from "@/lib/services/bookmarks-service";
import { currentAppPath } from "@/lib/url-state";

/** A saved address. Ones with filters, or for the screen already open, load afresh so the filters apply. */
function BookmarkLink({ bookmark, onNavigate }: { bookmark: Bookmark; onNavigate: () => void }) {
  const pathname = usePathname();
  const className = "min-w-0 flex-1 truncate px-4 py-2.5 text-sm text-[var(--color-text-global)]";
  const reload = bookmark.path.includes("?") || bookmark.path === pathname;
  return reload ? (
    <a href={bookmark.path} title={bookmark.path} role="menuitem" onClick={onNavigate} className={className}>{bookmark.label}</a>
  ) : (
    <Link href={bookmark.path} title={bookmark.path} role="menuitem" onClick={onNavigate} className={className}>{bookmark.label}</Link>
  );
}

type Draft = { id: string | null; label: string; path: string };

export function BookmarksFlyout({ onNavigate, onEditing, onCustomize }: { onNavigate: () => void; onEditing: (editing: boolean) => void; onCustomize: () => void }) {
  const { bookmarks, loaded, error } = useBookmarkState();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const edit = (next: Draft | null) => {
    setDraft(next);
    setProblem(null);
    onEditing(next !== null);
  };

  const addCurrent = () => {
    const path = currentAppPath();
    const existing = bookmarks.find((bookmark) => bookmark.path === path);
    edit(existing ?? { id: null, label: pageName(path), path });
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      edit(null);
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const label = draft.label.trim();
    const path = toAppPath(draft.path, window.location.origin);
    if (!label) return setProblem("Give the bookmark a name.");
    if (!path) return setProblem("Enter a page of this app, such as /reports/profit-loss.");
    void run(() => (draft.id ? updateBookmark(draft.id, { label, path }) : addBookmark({ label, path })));
  }

  const input = "mt-1 w-full rounded border border-[var(--color-divider-secondary)] bg-[var(--color-container-background-primary)] px-2 py-1.5 text-sm text-[var(--color-text-global)]";

  return (
    <div role="menu" aria-label="Bookmarks" className="w-72 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-2 shadow-lg">
      <div className="flex items-center justify-between px-4 pb-2 pt-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">Bookmarks</p>
        <button type="button" aria-label="Customize preferences" title="Customize preferences" onClick={onCustomize} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? <p className="px-4 py-2 text-sm text-[var(--color-text-primary)]">{error}</p> : null}
      {loaded && !error && bookmarks.length === 0 ? <p className="px-4 py-2 text-sm text-[var(--color-text-primary)]">Add a bookmark to get started.</p> : null}
      <div className="max-h-[45vh] overflow-y-auto">
        {bookmarks.map((bookmark) => (
          <div key={bookmark.id} className="flex items-center hover:bg-[var(--color-action-passive-subtle-hover)]">
            <BookmarkLink bookmark={bookmark} onNavigate={onNavigate} />
            <button type="button" aria-label={`Edit ${bookmark.label}`} onClick={() => edit(bookmark)} className="mr-2 rounded p-1 text-[var(--color-icon-secondary)]">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-1 border-t border-[var(--color-divider-tertiary)] pt-1">
        {draft ? (
          <form onSubmit={save} className="px-4 py-2">
            <p className="text-sm font-semibold text-[var(--color-text-global)]">{draft.id ? "Edit bookmark" : "Create bookmark"}</p>
            <label className="mt-2 block text-xs text-[var(--color-text-primary)]">
              Bookmark label
              <input autoFocus maxLength={80} value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} className={input} />
            </label>
            <label className="mt-2 block text-xs text-[var(--color-text-primary)]">
              Page address
              <input value={draft.path} onChange={(event) => setDraft({ ...draft, path: event.target.value })} className={input} />
            </label>
            {problem ? <p role="alert" className="mt-2 text-xs text-[var(--color-text-negative,#d52b1e)]">{problem}</p> : null}
            <div className="mt-3 flex justify-between gap-2">
              <button type="button" disabled={busy} onClick={() => (draft.id ? void run(() => removeBookmark(draft.id!)) : edit(null))} className="rounded border border-[var(--color-divider-secondary)] px-3 py-1.5 text-sm font-semibold text-[var(--color-text-global)]">
                Remove
              </button>
              <button type="submit" disabled={busy} className="rounded bg-[var(--color-action-standard)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                Save
              </button>
            </div>
          </form>
        ) : (
          <button type="button" role="menuitem" disabled={!loaded || Boolean(error)} onClick={addCurrent} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)] disabled:text-[var(--color-text-disabled)]">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add current page
          </button>
        )}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus, SlidersHorizontal } from "lucide-react";

import { BookmarkForm, draftForCurrentPage, type BookmarkDraft } from "@/components/bookmarks/bookmark-form";
import { useBookmarkState } from "@/lib/bookmarks/store";
import type { Bookmark } from "@/lib/services/bookmarks-service";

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

export function BookmarksFlyout({ onNavigate, onEditing, onCustomize }: { onNavigate: () => void; onEditing: (editing: boolean) => void; onCustomize: () => void }) {
  const { bookmarks, loaded, error } = useBookmarkState();
  const [draft, setDraft] = useState<BookmarkDraft | null>(null);

  const edit = (next: BookmarkDraft | null) => {
    setDraft(next);
    onEditing(next !== null);
  };

  const addCurrent = () => edit(draftForCurrentPage(bookmarks));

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
          <BookmarkForm key={draft.id ?? "new"} initial={draft} onDone={() => edit(null)} />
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

"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Check, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";

import { BookmarkForm, draftForCurrentPage, filterSummary, useRemoveBookmark, type BookmarkDraft } from "@/components/bookmarks/bookmark-form";
import { useToast } from "@/components/ui/toast/toast-context";
import { pageIcon, pageTitle } from "@/lib/bookmarks/pages";
import { samePage } from "@/lib/bookmarks/paths";
import { useAccountNames } from "@/lib/bookmarks/use-account-names";
import { useBookmarkState } from "@/lib/bookmarks/store";
import type { Bookmark } from "@/lib/services/bookmarks-service";

/** A saved address. Ones with filters, or for the screen already open, load afresh so the filters apply. */
function BookmarkLink({ bookmark, detail, current, onNavigate }: { bookmark: Bookmark; detail: string; current: boolean; onNavigate: () => void }) {
  const pathname = usePathname();
  const Icon = pageIcon(bookmark.path);
  const className = "flex min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2";
  const reload = bookmark.path.includes("?") || bookmark.path === pathname;
  const content = (
    <>
      <Icon className={`h-4 w-4 shrink-0 ${current ? "text-[var(--color-action-standard)]" : "text-[var(--color-icon-secondary)]"}`} aria-hidden="true" />
      <span className="min-w-0">
        <span className={`block truncate text-sm text-[var(--color-text-global)] ${current ? "font-semibold" : ""}`}>{bookmark.label}</span>
        {detail ? <span className="block truncate text-xs text-[var(--color-icon-secondary)]">{detail}</span> : null}
      </span>
    </>
  );
  const shared = { role: "menuitem", onClick: onNavigate, className, "aria-current": current ? ("page" as const) : undefined };
  return reload ? <a href={bookmark.path} {...shared}>{content}</a> : <Link href={bookmark.path} {...shared}>{content}</Link>;
}

export function BookmarksFlyout({ onNavigate, onEditing, onCustomize }: { onNavigate: () => void; onEditing: (editing: boolean) => void; onCustomize: () => void }) {
  const { bookmarks, loaded, error } = useBookmarkState();
  const [draft, setDraft] = useState<BookmarkDraft | null>(null);
  const nameOf = useAccountNames(bookmarks.map((bookmark) => bookmark.path));
  const remove = useRemoveBookmark();
  const { toast } = useToast();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const address = search ? `${pathname}?${search}` : pathname;
  const currentSaved = bookmarks.some((bookmark) => samePage(bookmark.path, address));

  const edit = (next: BookmarkDraft | null) => {
    setDraft(next);
    onEditing(next !== null);
  };

  const addCurrent = () => edit(draftForCurrentPage(bookmarks));

  return (
    <div role="menu" aria-label="Bookmarks" className="w-80 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-2 shadow-lg">
      <div className="flex items-center justify-between px-4 pb-2 pt-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">Bookmarks</p>
        <button type="button" aria-label="Customize preferences" title="Customize preferences" onClick={onCustomize} className="rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? <p className="px-4 py-2 text-sm text-[var(--color-text-primary)]">{error}</p> : null}
      {loaded && !error && bookmarks.length === 0 && !draft ? (
        <div className="px-4 py-2">
          <p className="text-sm text-[var(--color-text-global)]">Add a bookmark to get started.</p>
          <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">Save any screen, with its filters, and reach it from here.</p>
        </div>
      ) : null}
      <div className="max-h-[45vh] overflow-y-auto">
        {bookmarks.map((bookmark) => (
          <div key={bookmark.id} className={`group flex items-center pr-2 hover:bg-[var(--color-action-passive-subtle-hover)] ${samePage(bookmark.path, address) ? "bg-[var(--color-action-passive-subtle-hover)]" : ""}`}>
            <BookmarkLink bookmark={bookmark} detail={filterSummary(bookmark.path, nameOf)} current={samePage(bookmark.path, address)} onNavigate={onNavigate} />
            <div className="flex shrink-0 opacity-0 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
              <button type="button" aria-label={`Edit ${bookmark.label}`} title="Edit" onClick={() => edit({ ...bookmark, page: pageTitle(bookmark.path) })} className="rounded p-1.5 text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button type="button" aria-label={`Remove ${bookmark.label}`} title="Remove" onClick={() => void remove(bookmark).catch(() => toast({ variant: "error", title: "Couldn't remove that bookmark" }))} className="rounded p-1.5 text-[var(--color-icon-secondary)] hover:text-[var(--color-negative)]">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-1 border-t border-[var(--color-divider-tertiary)] pt-1">
        {draft ? (
          <BookmarkForm key={draft.id ?? "new"} initial={draft} onDone={() => edit(null)} />
        ) : (
          <button type="button" role="menuitem" disabled={!loaded || Boolean(error)} onClick={addCurrent} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)] disabled:text-[var(--color-text-disabled)]">
            {currentSaved ? <Check className="h-4 w-4 text-[var(--color-action-standard)]" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {currentSaved ? "This page is saved – edit" : "Add current page"}
          </button>
        )}
      </div>
    </div>
  );
}

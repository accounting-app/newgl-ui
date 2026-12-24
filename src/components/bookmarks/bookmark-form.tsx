"use client";

import { useState, type FormEvent } from "react";

import { useToast } from "@/components/ui/toast/toast-context";
import { describeFilters, suggestedLabel, type NameOf } from "@/lib/bookmarks/describe";
import { currentPageName, pageTitle } from "@/lib/bookmarks/pages";
import { samePage, toAppPath } from "@/lib/bookmarks/paths";
import { addBookmark, bookmarkIndex, removeBookmark, restoreBookmark, updateBookmark } from "@/lib/bookmarks/store";
import { useAccountNames } from "@/lib/bookmarks/use-account-names";
import type { Bookmark } from "@/lib/services/bookmarks-service";
import { currentAppPath } from "@/lib/url-state";

/** A null label means "suggest one", which waits for account names to load. */
export type BookmarkDraft = { id: string | null; label: string | null; path: string; page: string };

/** The bookmark for the screen as it is now: the saved one if there is one, else a new one to name. */
export function draftForCurrentPage(bookmarks: Bookmark[]): BookmarkDraft {
  const path = currentAppPath();
  const saved = bookmarks.find((bookmark) => samePage(bookmark.path, path));
  return saved ? { ...saved, page: pageTitle(saved.path) } : { id: null, label: null, path, page: currentPageName(path) };
}

/** Removes at once, with a way back. */
export function useRemoveBookmark() {
  const { toast } = useToast();
  return async (bookmark: { id: string; label: string; path: string }) => {
    const index = bookmarkIndex(bookmark.id);
    await removeBookmark(bookmark.id);
    toast({
      variant: "success",
      title: "Bookmark removed",
      description: bookmark.label,
      duration: 7000,
      action: { label: "Undo", onClick: () => void restoreBookmark({ label: bookmark.label, path: bookmark.path }, index).catch(() => toast({ variant: "error", title: "Couldn't bring the bookmark back" })) }
    });
  };
}

export function filterSummary(path: string, nameOf: NameOf): string {
  return describeFilters(path, nameOf).join(" · ");
}

export function BookmarkForm({ initial, onDone }: { initial: BookmarkDraft; onDone: () => void }) {
  const [label, setLabel] = useState(initial.label);
  const [path, setPath] = useState(initial.path);
  const [showAddress, setShowAddress] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameOf = useAccountNames([path]);
  const remove = useRemoveBookmark();
  const { toast } = useToast();

  const filters = describeFilters(path, nameOf);
  const shown = label ?? suggestedLabel(initial.page, filters);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      onDone();
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : "That didn't save. Try again.");
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const name = shown.trim();
    const address = toAppPath(path, window.location.origin);
    if (!name) return setProblem("Give the bookmark a name.");
    if (!address) {
      setShowAddress(true);
      return setProblem("Enter a page of this app, such as /reports/profit-loss.");
    }
    void run(async () => {
      if (initial.id) await updateBookmark(initial.id, { label: name, path: address });
      else await addBookmark({ label: name, path: address });
      toast({ variant: "success", title: initial.id ? "Bookmark updated" : "Bookmark saved", description: name });
    });
  }

  const input = "mt-1 w-full rounded border border-[var(--color-divider-secondary)] bg-[var(--color-container-background-primary)] px-3 py-2 text-sm text-[var(--color-text-global)]";

  return (
    <form onSubmit={save} className="px-4 py-2">
      <p className="text-sm font-semibold text-[var(--color-text-global)]">{initial.id ? "Edit bookmark" : "New bookmark"}</p>
      <label className="mt-3 block text-xs font-medium text-[var(--color-text-primary)]">
        Name
        <input autoFocus maxLength={80} value={shown} onFocus={(event) => event.target.select()} onChange={(event) => setLabel(event.target.value)} className={input} />
      </label>

      <div className="mt-3 rounded bg-[var(--color-action-passive-subtle-hover)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
        <p className="font-semibold text-[var(--color-text-global)]">{pageTitle(path)}</p>
        {filters.length ? (
          <ul className="mt-1 flex flex-wrap gap-1">
            {filters.map((filter) => (
              <li key={filter} className="rounded-full border border-[var(--color-divider-secondary)] px-2 py-0.5">{filter}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-0.5">Opens with its usual view.</p>
        )}
      </div>

      {showAddress ? (
        <label className="mt-2 block text-xs font-medium text-[var(--color-text-primary)]">
          Page address
          <input value={path} onChange={(event) => setPath(event.target.value)} className={input} />
        </label>
      ) : (
        <button type="button" onClick={() => setShowAddress(true)} className="mt-2 text-xs font-semibold text-[var(--color-link-action)] hover:underline">
          Edit address
        </button>
      )}

      {problem ? <p role="alert" className="mt-2 text-xs text-[var(--color-negative)]">{problem}</p> : null}
      <div className="mt-3 flex justify-between gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => (initial.id ? void run(() => remove({ id: initial.id!, label: initial.label ?? shown, path: initial.path })) : onDone())}
          className="rounded border border-[var(--color-divider-secondary)] px-4 py-1.5 text-sm font-semibold text-[var(--color-text-global)]"
        >
          {initial.id ? "Remove" : "Cancel"}
        </button>
        <button type="submit" disabled={busy} className="rounded bg-[var(--color-action-standard)] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          Save
        </button>
      </div>
    </form>
  );
}

"use client";

import { useState, type FormEvent } from "react";

import { pageName } from "@/lib/bookmarks/pages";
import { samePage, toAppPath } from "@/lib/bookmarks/paths";
import { addBookmark, removeBookmark, updateBookmark } from "@/lib/bookmarks/store";
import type { Bookmark } from "@/lib/services/bookmarks-service";
import { currentAppPath } from "@/lib/url-state";

export type BookmarkDraft = { id: string | null; label: string; path: string };

/** The bookmark for the screen as it is now: the saved one if there is one, else a new one to name. */
export function draftForCurrentPage(bookmarks: Bookmark[]): BookmarkDraft {
  const path = currentAppPath();
  return bookmarks.find((bookmark) => samePage(bookmark.path, path)) ?? { id: null, label: pageName(path), path };
}

export function BookmarkForm({ initial, onDone }: { initial: BookmarkDraft; onDone: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    const label = draft.label.trim();
    const path = toAppPath(draft.path, window.location.origin);
    if (!label) return setProblem("Give the bookmark a name.");
    if (!path) return setProblem("Enter a page of this app, such as /reports/profit-loss.");
    void run(() => (draft.id ? updateBookmark(draft.id, { label, path }) : addBookmark({ label, path })));
  }

  const input = "mt-1 w-full rounded border border-[var(--color-divider-secondary)] bg-[var(--color-container-background-primary)] px-2 py-1.5 text-sm text-[var(--color-text-global)]";

  return (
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
        <button type="button" disabled={busy} onClick={() => (draft.id ? void run(() => removeBookmark(draft.id!)) : onDone())} className="rounded border border-[var(--color-divider-secondary)] px-3 py-1.5 text-sm font-semibold text-[var(--color-text-global)]">
          Remove
        </button>
        <button type="submit" disabled={busy} className="rounded bg-[var(--color-action-standard)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          Save
        </button>
      </div>
    </form>
  );
}

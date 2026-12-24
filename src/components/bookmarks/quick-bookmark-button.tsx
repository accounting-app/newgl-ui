"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Bookmark } from "lucide-react";

import { BookmarkForm, draftForCurrentPage, type BookmarkDraft } from "@/components/bookmarks/bookmark-form";
import { samePage } from "@/lib/bookmarks/paths";
import { useBookmarkState } from "@/lib/bookmarks/store";

/** Top-bar shortcut for "Add current page". The icon is filled when the screen is already saved. */
export function QuickBookmarkButton() {
  return (
    <Suspense fallback={null}>
      <QuickBookmark />
    </Suspense>
  );
}

function QuickBookmark() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const address = search ? `${pathname}?${search}` : pathname;
  const { bookmarks, loaded, error } = useBookmarkState();
  const [draft, setDraft] = useState<BookmarkDraft | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const saved = bookmarks.some((bookmark) => samePage(bookmark.path, address));
  const label = saved ? "Edit bookmark for this page" : "Bookmark this page";

  // Moving to another screen leaves nothing to save here.
  useEffect(() => setDraft(null), [pathname]);
  useEffect(() => {
    if (!draft) return;
    const outside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setDraft(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [draft]);

  return (
    <div
      ref={wrapper}
      className="relative"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !draft) return;
        setDraft(null);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={draft !== null}
        disabled={!loaded || Boolean(error)}
        onClick={() => setDraft(draft ? null : draftForCurrentPage(bookmarks))}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-divider-tertiary)] text-[var(--color-icon-secondary)] transition-colors hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)] disabled:opacity-50"
      >
        <Bookmark className={`h-4 w-4 ${saved ? "fill-[var(--color-action-standard)] text-[var(--color-action-standard)]" : ""}`} aria-hidden="true" />
      </button>
      {draft ? (
        <div role="dialog" aria-label={label} className="absolute right-0 top-full mt-2 w-72 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] py-2 shadow-lg">
          <BookmarkForm initial={draft} onDone={() => setDraft(null)} />
        </div>
      ) : null}
    </div>
  );
}

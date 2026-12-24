"use client";

import { useSyncExternalStore } from "react";

import * as service from "@/lib/services/bookmarks-service";
import type { Bookmark, BookmarkInput, NavPreferences } from "@/lib/services/bookmarks-service";

// One copy of my bookmarks and navigation choices for the rail, the flyout and the preferences window.

type State = { bookmarks: Bookmark[]; prefs: NavPreferences; loaded: boolean; error: string | null };
const EMPTY: State = { bookmarks: [], prefs: { showLabels: true, apps: [] }, loaded: false, error: null };

let state = EMPTY;
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useBookmarkState = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);

/** Starts from empty, so one sign-in never sees the previous one's list. */
export async function loadBookmarks(): Promise<void> {
  set(EMPTY);
  try {
    const [bookmarks, prefs] = await Promise.all([service.listBookmarks(), service.getNavPreferences()]);
    set({ bookmarks, prefs, loaded: true });
  } catch {
    set({ loaded: true, error: "Bookmarks couldn't be loaded. Reload the page to try again." });
  }
}

export async function addBookmark(input: BookmarkInput) {
  const added = await service.addBookmark(input);
  set({ bookmarks: [...state.bookmarks, added] });
}

export async function updateBookmark(id: string, input: BookmarkInput) {
  const saved = await service.updateBookmark(id, input);
  set({ bookmarks: state.bookmarks.map((bookmark) => (bookmark.id === id ? saved : bookmark)) });
}

export async function removeBookmark(id: string) {
  await service.removeBookmark(id);
  set({ bookmarks: state.bookmarks.filter((bookmark) => bookmark.id !== id) });
}

/** Puts a removed bookmark back where it was. */
export async function restoreBookmark(input: BookmarkInput, index: number) {
  await addBookmark(input);
  const list = state.bookmarks.filter((bookmark) => bookmark.path !== input.path);
  list.splice(index, 0, state.bookmarks.find((bookmark) => bookmark.path === input.path)!);
  set({ bookmarks: await service.replaceBookmarks(list.map(({ label, path }) => ({ label, path }))) });
}

export function bookmarkIndex(id: string): number {
  return state.bookmarks.findIndex((bookmark) => bookmark.id === id);
}

export async function savePreferences(items: BookmarkInput[], prefs: NavPreferences) {
  const bookmarks = await service.replaceBookmarks(items.map(({ label, path }) => ({ label, path })));
  set({ bookmarks });
  set({ prefs: await service.saveNavPreferences(prefs) });
}

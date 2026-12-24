import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Each person's bookmarks and left-navigation choices, per company (newgl-api bookmarks.ts).
export type Bookmark = { id: string; label: string; path: string };
export type BookmarkInput = { label: string; path: string };
export type NavPreferences = { showLabels: boolean; apps: { id: string; visible: boolean }[] };

export const listBookmarks = () => request<Bookmark[]>(BASE_API_URL, "/bookmarks");
export const addBookmark = (input: BookmarkInput) => request<Bookmark>(BASE_API_URL, "/bookmarks", { method: "POST", body: JSON.stringify(input) });
export const updateBookmark = (id: string, input: BookmarkInput) => request<Bookmark>(BASE_API_URL, `/bookmarks/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const replaceBookmarks = (items: BookmarkInput[]) => request<Bookmark[]>(BASE_API_URL, "/bookmarks", { method: "PUT", body: JSON.stringify({ items }) });
export async function removeBookmark(id: string): Promise<void> {
  await request(BASE_API_URL, `/bookmarks/${id}`, { method: "DELETE" });
}
export const getNavPreferences = () => request<NavPreferences>(BASE_API_URL, "/nav-preferences");
export const saveNavPreferences = (prefs: NavPreferences) => request<NavPreferences>(BASE_API_URL, "/nav-preferences", { method: "PUT", body: JSON.stringify(prefs) });

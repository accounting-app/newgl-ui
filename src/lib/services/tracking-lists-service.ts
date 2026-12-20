import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Classes and locations (newgl-api tracking-lists.ts). A nested item's name is "Parent:Child".
export type TrackingKind = "class" | "location";
export type TrackingItem = { id: string; name: string; active: boolean; createdAt: string };

export const listTrackingItems = (kind: TrackingKind) => request<TrackingItem[]>(BASE_API_URL, `/tracking-lists/${kind}`);
export const createTrackingItem = (kind: TrackingKind, name: string) => request<TrackingItem>(BASE_API_URL, `/tracking-lists/${kind}`, { method: "POST", body: JSON.stringify({ name }) });
export const updateTrackingItem = (kind: TrackingKind, id: string, patch: { name?: string; active?: boolean }) => request<TrackingItem>(BASE_API_URL, `/tracking-lists/${kind}/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
export async function deleteTrackingItem(kind: TrackingKind, id: string): Promise<void> {
  await request(BASE_API_URL, `/tracking-lists/${kind}/${id}`, { method: "DELETE" });
}

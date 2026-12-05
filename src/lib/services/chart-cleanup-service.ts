import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

// Chart of accounts "Cleanup history" for the caller's active company (newgl-api's chart-cleanup-log.ts).
export type CleanupJob = "Edit mode" | "Cleanup session";

export type CleanupEntry = { id: string; at: string; job: CleanupJob; approvedBy: string; description: string };

export const CLEANUP_JOBS: CleanupJob[] = ["Edit mode", "Cleanup session"];

export const listCleanupEntries = (days?: number) => request<CleanupEntry[]>(BASE_API_URL, `/chart-cleanup-log${days ? `?days=${days}` : ""}`);
export const addCleanupEntry = (job: CleanupJob, description: string) => request<CleanupEntry>(BASE_API_URL, "/chart-cleanup-log", { method: "POST", body: JSON.stringify({ job, description }) });

import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";
import type { ContactNote, ContactTask, NoteComment } from "@/lib/contacts/contact-extras";

// What hangs off a customer or a vendor on the server (see newgl-api's contact-records.ts):
// the company's custom fields, and each contact's notes and tasks.

export type ContactPath = "customers" | "vendors";
export type CustomFieldKind = "CUSTOMER" | "VENDOR";
export type CustomField = { id: string; kind: CustomFieldKind; name: string; createdAt: string };
/** Custom fields allowed per kind of contact. */
export const MAX_CUSTOM_FIELDS = 3;

export function listCustomFields(kind?: CustomFieldKind): Promise<CustomField[]> {
  return request<CustomField[]>(BASE_API_URL, `/custom-fields${kind ? `?kind=${kind}` : ""}`);
}
export function createCustomField(kind: CustomFieldKind, name: string): Promise<CustomField> {
  return request<CustomField>(BASE_API_URL, "/custom-fields", { method: "POST", body: JSON.stringify({ kind, name }) });
}
export function renameCustomField(id: string, name: string): Promise<CustomField> {
  return request<CustomField>(BASE_API_URL, `/custom-fields/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });
}
export async function deleteCustomField(id: string): Promise<void> {
  await request(BASE_API_URL, `/custom-fields/${id}`, { method: "DELETE" });
}

export type NoteInput = { title?: string | null; body?: string; author?: string | null; starred?: boolean; comments?: NoteComment[] };

export function listContactNotes(kind: ContactPath, contactId: string): Promise<ContactNote[]> {
  return request<ContactNote[]>(BASE_API_URL, `/contacts/${kind}/${contactId}/notes`);
}
export function createContactNote(kind: ContactPath, contactId: string, input: NoteInput): Promise<ContactNote> {
  return request<ContactNote>(BASE_API_URL, `/contacts/${kind}/${contactId}/notes`, { method: "POST", body: JSON.stringify(input) });
}
export function updateContactNote(noteId: string, patch: NoteInput): Promise<ContactNote> {
  return request<ContactNote>(BASE_API_URL, `/contact-notes/${noteId}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function deleteContactNote(noteId: string): Promise<void> {
  await request(BASE_API_URL, `/contact-notes/${noteId}`, { method: "DELETE" });
}

export type TaskInput = { title?: string; priority?: ContactTask["priority"]; assignedTo?: string; dueDate?: string | null };

export function listContactTasks(kind: ContactPath, contactId: string): Promise<ContactTask[]> {
  return request<ContactTask[]>(BASE_API_URL, `/contacts/${kind}/${contactId}/tasks`);
}
export function createContactTask(kind: ContactPath, contactId: string, input: TaskInput & { title: string }): Promise<ContactTask> {
  return request<ContactTask>(BASE_API_URL, `/contacts/${kind}/${contactId}/tasks`, { method: "POST", body: JSON.stringify(input) });
}
export function updateContactTask(taskId: string, patch: TaskInput): Promise<ContactTask> {
  return request<ContactTask>(BASE_API_URL, `/contact-tasks/${taskId}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function deleteContactTask(taskId: string): Promise<void> {
  await request(BASE_API_URL, `/contact-tasks/${taskId}`, { method: "DELETE" });
}

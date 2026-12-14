import { BASE_API_URL } from "@/configuration";
import type { DocumentLine } from "@/lib/accounting/document-lines";
import { request } from "@/lib/services/http-service-container";

// Purchase orders, sales orders, delayed charges and delayed credits (newgl-api's documents.ts). None posts to the books.
export type DocumentKind = "PURCHASE_ORDER" | "SALES_ORDER" | "DELAYED_CHARGE" | "DELAYED_CREDIT";

/** A purchase order line names an expense account; the others name a product. */
export type NonPostingLine = DocumentLine & { accountId?: string };

export type NonPostingDocument = {
  id: string;
  kind: DocumentKind;
  contactId: string;
  docNumber?: string;
  docDate: string;
  dueDate?: string;
  lines: NonPostingLine[];
  taxRate?: number;
  taxAmount: number;
  amount: number;
  memo?: string;
  status: "OPEN" | "CLOSED";
  convertedId?: string;
  createdAt: string;
};

export type DocumentInput = {
  kind: DocumentKind;
  contactId: string;
  docNumber?: string;
  docDate: string;
  dueDate?: string;
  lines: NonPostingLine[];
  taxRate?: number;
  memo?: string;
};

export function listDocuments(kind: DocumentKind): Promise<NonPostingDocument[]> {
  return request<NonPostingDocument[]>(BASE_API_URL, `/documents?kind=${kind}`);
}

export function createDocument(input: DocumentInput): Promise<NonPostingDocument> {
  return request<NonPostingDocument>(BASE_API_URL, "/documents", { method: "POST", body: JSON.stringify(input) });
}

export function updateDocument(id: string, patch: Partial<Omit<DocumentInput, "kind">> & { status?: "OPEN" | "CLOSED"; convertedId?: string }): Promise<NonPostingDocument> {
  return request<NonPostingDocument>(BASE_API_URL, `/documents/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function deleteDocument(id: string): Promise<void> {
  await request(BASE_API_URL, `/documents/${id}`, { method: "DELETE" });
}

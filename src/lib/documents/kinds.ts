import type { DocumentKind } from "@/lib/services/documents-service";

export type KindConfig = {
  kind: DocumentKind;
  title: string;
  plural: string;
  path: string;
  contact: "customer" | "vendor";
  dueLabel: string;
  /** The button that turns an open one into a real document. */
  convertLabel: string;
};

export const DOCUMENT_KINDS = {
  PURCHASE_ORDER: { kind: "PURCHASE_ORDER", title: "Purchase order", plural: "Purchase orders", path: "/all-apps/expenses-bills/purchase-orders", contact: "vendor", dueLabel: "Ship by (optional)", convertLabel: "Create bill" },
  SALES_ORDER: { kind: "SALES_ORDER", title: "Sales order", plural: "Sales orders", path: "/all-apps/customer-hub/sales-orders", contact: "customer", dueLabel: "Ship by (optional)", convertLabel: "Create invoice" },
  DELAYED_CHARGE: { kind: "DELAYED_CHARGE", title: "Delayed charge", plural: "Delayed charges", path: "/all-apps/customer-hub/delayed-charges", contact: "customer", dueLabel: "Invoice by (optional)", convertLabel: "Add to invoice" },
  DELAYED_CREDIT: { kind: "DELAYED_CREDIT", title: "Delayed credit", plural: "Delayed credits", path: "/all-apps/customer-hub/delayed-credits", contact: "customer", dueLabel: "Apply by (optional)", convertLabel: "Create credit memo" }
} as const satisfies Record<DocumentKind, KindConfig>;

/** Where "Copy to" on another form leaves a draft for a new document of one kind. */
export const documentCopyKey = (kind: DocumentKind) => `newgl:document-copy:v1:${kind}`;

export type CopiedDraft = { contactName?: string; memo?: string; lines: { accountId?: string; description?: string; amount: string }[] };

/** The note a bill or credit memo draft carries so saving it closes the document it came from. */
export const SOURCE_DOCUMENT_FIELD = "documentId";

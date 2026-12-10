"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { SendEmailDialog, type SendEmailRequest } from "@/components/email/send-email-dialog";
import { useCompany } from "@/lib/company/company-provider";
import { useSalesData } from "@/components/sales/use-sales-data";
import { createPaymentLink, getPaymentStatus, type PaymentStatus } from "@/lib/services/payments-service";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Make a card-payment link for an open invoice: copy it, or send it to the customer. */
export function PaymentLinkDialog({ invoiceId, onClose }: { invoiceId?: string; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const { activeCompany } = useCompany();
  const { customers, invoices } = useSalesData();
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [chosen, setChosen] = useState(invoiceId ?? "");
  const [link, setLink] = useState<{ url: string; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [emailRequest, setEmailRequest] = useState<SendEmailRequest | null>(null);

  useEffect(() => {
    void getPaymentStatus().then(setStatus).catch(() => setError("Could not check your payment setup."));
  }, []);

  const open = useMemo(() => invoices.filter((i) => i.status === "OPEN" && i.openBalance > 0), [invoices]);
  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? "Customer";
  const invoice = open.find((i) => i.id === chosen);
  const ready = status?.platformConfigured && status.connected && status.chargesEnabled;

  async function create() {
    if (!invoice) return setError("Choose an open invoice.");
    setBusy(true);
    setError("");
    try {
      setLink(await createPaymentLink(invoice.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the link.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast({ variant: "success", title: "Payment link copied" });
    } catch {
      toast({ variant: "error", title: "Could not copy. Select the link and copy it by hand." });
    }
  }

  function email() {
    if (!link || !invoice) return;
    const customer = customers.find((c) => c.id === invoice.customerId);
    const company = activeCompany?.label || activeCompany?.name || "";
    setEmailRequest({
      kind: "INVOICE",
      relatedId: invoice.id,
      to: customer?.email ?? "",
      subject: `Invoice ${invoice.invoiceNumber ?? ""} from ${company}`.replace("  ", " "),
      message: `Hi ${customer?.name ?? ""},\n\nYou can pay ${money(link.amount)} for your invoice online by card or bank transfer:\n${link.url}\n\nThank you for your business.`,
      summary: `Payment link, ${money(link.amount)}`
    });
  }

  return (
    <>
      <Modal open onClose={onClose} title="Create payment link" size="md">
        <div className="space-y-4">
          {status && !status.platformConfigured ? (
            <p role="status" className="text-sm text-[var(--color-text-primary)]">Online payments aren&apos;t set up on this server yet, so links can&apos;t be created.</p>
          ) : status && !ready ? (
            <div className="space-y-3">
              <p role="status" className="text-sm text-[var(--color-text-primary)]">{status.connected ? "Your Stripe account isn't ready to take payments yet. Finish setup first." : "Connect a Stripe account to take card payments."}</p>
              <Button onClick={() => { onClose(); router.push("/all-apps/sales-get-paid/payouts"); }}>Set up payments</Button>
            </div>
          ) : (
            <>
              <Select
                label="Open invoice"
                value={chosen}
                onChange={(value) => { setChosen(value); setLink(null); }}
                options={open.map((i) => ({ value: i.id, label: `${i.invoiceNumber ? `#${i.invoiceNumber} ` : ""}${customerName(i.customerId)} - ${money(i.openBalance)}` }))}
                placeholder={open.length === 0 ? "No open invoices" : "Choose an invoice"}
                allowCustomValue={false}
              />
              {link ? (
                <div className="space-y-2">
                  <p className="text-sm text-[var(--color-text-primary)]">Link for {money(link.amount)}:</p>
                  <input readOnly aria-label="Payment link" value={link.url} onFocus={(event) => event.currentTarget.select()} className="w-full rounded border border-[var(--color-input-border-primary)] bg-[var(--color-input-background)] px-3 py-2 text-sm" />
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => void copy()}>Copy link</Button>
                    <Button variant="secondary" onClick={email}>Send by email</Button>
                  </div>
                </div>
              ) : (
                <Button onClick={() => void create()} disabled={busy || !chosen}>{busy ? "Creating..." : "Create link"}</Button>
              )}
              <p className="text-xs text-[var(--color-icon-secondary)]">When the customer pays, the payment is recorded and the invoice is marked paid automatically.</p>
            </>
          )}
          {error ? <p role="alert" className="text-sm text-[var(--color-negative)]">{error}</p> : null}
        </div>
      </Modal>
      <SendEmailDialog request={emailRequest} onClose={() => setEmailRequest(null)} />
    </>
  );
}

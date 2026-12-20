"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { formatUsDate } from "@/shared/utils/date";
import { getPaymentStatus, getPayouts, startPaymentSetup, type PaymentStatus, type PayoutsResponse } from "@/lib/services/payments-service";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
const STATUS_LABEL: Record<string, string> = { paid: "Paid", pending: "Pending", in_transit: "In transit", canceled: "Canceled", failed: "Failed" };

// Online payments run on Stripe Connect: each company connects its own Stripe account, customers pay an
// invoice's payment link by card, and Stripe pays the money out to the company's bank. This page starts
// that setup and, once connected, shows the balance and the payouts Stripe has made.
export function PayoutsPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [payouts, setPayouts] = useState<PayoutsResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const current = await getPaymentStatus();
      setStatus(current);
      if (current.connected && current.chargesEnabled) setPayouts(await getPayouts().catch(() => null));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your payment setup.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function connect() {
    // First time: the QuickBooks-style setup form. After that, "Continue setup" goes straight back to Stripe.
    if (!status?.connected) return router.push("/paymentsactivation?p_prioritycode=getpaidonline");
    setBusy(true);
    try {
      window.location.href = (await startPaymentSetup()).url;
    } catch (err) {
      setBusy(false);
      toast({ variant: "error", title: "Could not start payment setup", description: err instanceof Error ? err.message : undefined });
    }
  }

  if (status?.connected && status.chargesEnabled) {
    return (
      <div>
        <div className="mb-6 flex flex-wrap gap-6">
          <div className="rounded-lg border border-[var(--color-divider-tertiary)] p-4"><p className="text-sm">Available to pay out</p><p className="text-2xl font-semibold text-[var(--color-text-global)]">{money(payouts?.balance.available ?? 0)}</p></div>
          <div className="rounded-lg border border-[var(--color-divider-tertiary)] p-4"><p className="text-sm">On its way</p><p className="text-2xl font-semibold text-[var(--color-text-global)]">{money(payouts?.balance.pending ?? 0)}</p></div>
        </div>
        {!status.payoutsEnabled ? <p role="status" className="mb-4 text-sm text-[var(--color-text-primary)]">Payouts are not enabled yet. Add your bank details in Stripe to receive your money.</p> : null}
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-[var(--color-divider-tertiary)]"><th className="py-2">Created</th><th>Arrives</th><th>Status</th><th className="text-right">Amount</th></tr></thead>
          <tbody>
            {(payouts?.payouts ?? []).length === 0 ? <tr><td colSpan={4} className="py-6 text-center text-[var(--color-icon-secondary)]">No payouts yet. They appear here once customers pay by card.</td></tr> : null}
            {(payouts?.payouts ?? []).map((p) => (
              <tr key={p.id} className="border-b border-[var(--color-divider-tertiary)]">
                <td className="py-2">{formatUsDate(p.createdAt.slice(0, 10))}</td>
                <td>{formatUsDate(p.arrivalDate)}</td>
                <td>{STATUS_LABEL[p.status] ?? p.status}</td>
                <td className="text-right">{money(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const unavailable = status && !status.platformConfigured;
  return (
    <div className="flex flex-col gap-8 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] p-10 lg:flex-row lg:items-center lg:justify-between">
      <div className="max-w-xl">
        <h2 className="text-4xl font-semibold leading-tight text-[var(--color-text-global)]">Get those payouts flowing</h2>
        <ol className="mt-6 flex flex-col gap-4">
          {["Connect your Stripe account", "Send invoices with a payment link", "Track payouts here as they come in"].map((step, index) => (
            <li key={step} className="flex items-start gap-3">
              <span className="text-2xl font-semibold text-[var(--color-positive)]">{index + 1}</span>
              <span className="pt-1 text-sm text-[var(--color-text-primary)]">{step}</span>
            </li>
          ))}
        </ol>
        {status?.connected ? <p role="status" className="mt-4 text-sm text-[var(--color-text-primary)]">Your Stripe account is created but setup isn&apos;t finished. Continue where you left off.</p> : null}
        {unavailable ? <p role="status" className="mt-4 text-sm text-[var(--color-text-primary)]">Online payments aren&apos;t set up on this server yet.</p> : null}
        {error ? <p role="alert" className="mt-4 text-sm text-[var(--color-negative)]">{error}</p> : null}
        <div className="mt-6">
          <Button onClick={() => void connect()} disabled={busy || !status || Boolean(unavailable)}>
            {busy ? "Opening Stripe..." : status?.connected ? "Continue setup" : "Get started"}
          </Button>
        </div>
      </div>
      <Wallet className="hidden h-28 w-28 shrink-0 text-[var(--color-positive)] lg:block" aria-hidden="true" />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Play } from "lucide-react";
import { PaymentLinkDialog } from "@/components/sales/payment-link-dialog";
import { Button } from "@/components/ui/button";
import { getPaymentStatus, type PaymentStatus } from "@/lib/services/payments-service";

const STEPS = [
  { title: "Set up online payments", body: "Add a bit of info about your business, and let us know where to deposit your payments." },
  { title: "Create your link", body: "Fill in your product or service info to get your link." },
  { title: "Share it and get paid", body: "Use email, text, or your social channels. Or display a QR code. We record a payment for each one." }
];

/** QuickBooks' /paymentrequests: the payment-link landing page, and the link maker once online payments are on. */
export function PaymentRequestsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void getPaymentStatus().then(setStatus).catch(() => setFailed(true));
  }, []);
  const ready = Boolean(status?.platformConfigured && status.connected && status.chargesEnabled);
  const start = () => router.push("/paymentsactivation?p_prioritycode=getpaidonline");

  return (
    <div className="px-6 pb-16 pt-5">
      <section className="max-w-[1100px] rounded-lg bg-[#dfebfb] px-[52px] py-10 text-[var(--color-text-global)] dark:bg-[#1f3550]">
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div className="max-w-[690px]">
            <h1 className="text-[56px] font-normal leading-[1.15]">Sit back and send a payment link</h1>
            <p className="mt-8 text-xl leading-8">Send a link, get paid anywhere. Need help getting set up? Reach out to support from the Help menu.</p>
            <button type="button" disabled title="The video isn't available yet" className="mt-5 flex cursor-not-allowed items-center gap-2 text-xl text-[var(--color-link-action)] opacity-80">
              <Play className="h-5 w-5 rounded-full border-2 border-current p-0.5" aria-hidden="true" />See how it works <span className="text-base text-[var(--color-text-primary)]">(3:31s)</span>
            </button>
            <ol className="mt-8 space-y-6">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-5">
                  <span aria-hidden="true" className="w-9 shrink-0 text-center text-[56px] font-light leading-none text-[#0b5d4b] dark:text-[#7fd1b9]">{index + 1}</span>
                  <div><p className="text-xl font-semibold">{step.title}</p><p className="mt-1 text-lg leading-7">{step.body}</p></div>
                </li>
              ))}
            </ol>
            <div className="mt-10 flex gap-4">
              {ready ? (
                <Button variant="primary" onClick={() => setCreating(true)}>Create payment link</Button>
              ) : (
                <Button variant="primary" onClick={start} disabled={status === null && !failed}>Get started</Button>
              )}
              <Button variant="secondary" onClick={() => window.open("https://stripe.com/pricing", "_blank", "noopener,noreferrer")}>See rates</Button>
            </div>
            {failed ? <p role="alert" className="mt-4 text-base text-[var(--color-negative)]">Could not check your payment setup. Try again in a moment.</p> : null}
            {status && !status.platformConfigured ? <p role="status" className="mt-4 text-base text-[var(--color-text-primary)]">Online payments aren&apos;t switched on for this server yet.</p> : null}
          </div>
          <div aria-hidden="true" className="relative hidden h-[400px] w-[430px] lg:block">
            <div className="absolute right-6 top-6 h-[210px] w-[210px] rounded-full bg-[#c4e6e8]" />
            <div className="absolute bottom-10 left-6 h-[210px] w-[210px] rounded-full bg-[#cfe5e8]" />
            <div className="absolute left-0 top-[90px] flex items-center gap-2 rounded-lg bg-[#2ca01c] px-4 py-2 text-lg font-bold text-white"><Link2 className="h-5 w-5" />pay.link</div>
            <div className="absolute left-[150px] top-[165px] rounded-lg bg-[#2ca01c] px-4 py-2 text-xl font-bold text-white">$ ✓</div>
          </div>
        </div>
      </section>

      <section className="mt-24 max-w-[1100px] border-t border-[var(--color-divider-tertiary)] pt-8">
        <h2 className="text-xl font-semibold uppercase tracking-wide text-[var(--color-text-global)]">Tips &amp; resources</h2>
        <ul className="mt-5 space-y-4 text-lg text-[var(--color-link-action)]">
          <li><button type="button" onClick={() => router.push("/all-apps/sales-get-paid/payouts")} className="hover:underline">See payouts</button></li>
          <li><button type="button" onClick={() => router.push("/all-apps/customer-hub/invoices")} className="hover:underline">Open invoices</button></li>
        </ul>
      </section>

      {creating ? <PaymentLinkDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

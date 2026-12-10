export const metadata = { title: "Payment received" };

// Where Stripe sends a customer after paying. Public: the customer has no login.
export default function PaymentThanksPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-container-background-primary)] px-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-[var(--color-text-global)]">Thank you, your payment was received</h1>
        <p className="mt-3 text-sm text-[var(--color-text-primary)]">You will get a receipt from the business. You can close this page.</p>
      </div>
    </main>
  );
}

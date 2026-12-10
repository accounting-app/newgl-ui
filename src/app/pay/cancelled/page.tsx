export const metadata = { title: "Payment cancelled" };

// Where Stripe sends a customer who backed out of the payment page. Public.
export default function PaymentCancelledPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-container-background-primary)] px-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-[var(--color-text-global)]">Payment cancelled</h1>
        <p className="mt-3 text-sm text-[var(--color-text-primary)]">Nothing was charged. Use the link you were sent to try again.</p>
      </div>
    </main>
  );
}

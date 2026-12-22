/**
 * Switches for the features that need an outside service (a company that isn't us has to be connected).
 * All of them are OFF for now: the buttons stay on the screen where QuickBooks has them, but they are greyed out
 * with a short reason, and nothing is sent anywhere. To switch one on later, set its variable to "true" in
 * the web app's environment (for example NEXT_PUBLIC_ENABLE_EMAIL=true) and rebuild.
 */
const on = (value: string | undefined) => value === "true";

export const externalServices = {
  /** Sending invoices, estimates, receipts and statements by email (needs an email provider). */
  email: on(process.env.NEXT_PUBLIC_ENABLE_EMAIL),
  /** Taking card payments, payouts and payment links (needs Stripe). */
  payments: on(process.env.NEXT_PUBLIC_ENABLE_PAYMENTS),
  /** Linking a bank or card account for automatic feeds (needs Plaid). */
  bankLink: on(process.env.NEXT_PUBLIC_ENABLE_BANK_LINK),
  /** AI suggestions, reading documents and the invoice assistant (needs the AI service). */
  ai: on(process.env.NEXT_PUBLIC_ENABLE_AI)
} as const;

/** The text shown on hover over a greyed-out outside-service control. */
export const OFF_REASON: Record<keyof typeof externalServices, string> = {
  email: "Email sending isn't switched on yet.",
  payments: "Card payments aren't switched on yet.",
  bankLink: "Linking a bank account isn't switched on yet.",
  ai: "AI features aren't switched on yet."
};

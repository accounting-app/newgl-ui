"use client";

import { ORDER_CHECKS_URL } from "@/configuration";

/** Opens the check-printing partner's ordering page in a new tab. Off (greyed, with the reason) until an address is configured. */
export function OrderChecksLink({ className, disabledClassName, children = "Order checks" }: { className: string; disabledClassName?: string; children?: string }) {
  if (!ORDER_CHECKS_URL) {
    return <button type="button" disabled title="Ordering checks isn't set up on this server yet" className={disabledClassName ?? `${className} cursor-not-allowed opacity-60`}>{children}</button>;
  }
  return <a href={ORDER_CHECKS_URL} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
}

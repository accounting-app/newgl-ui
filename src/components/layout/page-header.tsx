"use client";

import { FeedbackButton } from "@/components/layout/support-buttons";
import { MessageSquarePlus } from "lucide-react";
import type { ReactNode } from "react";

export const PAGE_TITLE_CLASS = "text-[32px] font-normal leading-10 text-[var(--color-text-global)]";

// "Section / Title" path above a screen title. Colours follow the theme (works in dark mode).
export function PageBreadcrumb({ section, title, className = "" }: { section: string; title: string; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={`mb-2 flex items-center gap-1.5 text-sm leading-[21px] ${className}`}>
      <span className="text-[var(--color-text-global)]">{section}</span>
      <span aria-hidden="true" className="text-[var(--color-text-global)]">/</span>
      <span aria-current="page" className="text-[var(--color-text-global)] opacity-75">{title}</span>
    </nav>
  );
}

// QBO's list-screen header: a breadcrumb row with Give feedback on the right,
// then the 32px title with the screen's action buttons on the right. Shared by
// Bank transactions and Chart of accounts so the two stay pixel-identical.
export function PageHeader({
  section,
  title,
  actions,
  topRight,
  className = ""
}: {
  section: string;
  title: string;
  actions?: ReactNode;
  /** Replaces the default "Give feedback" on the breadcrumb row (QBO's Chart of accounts has its own cluster there). */
  topRight?: ReactNode;
  className?: string;
}) {
  return (
    <>
      <div className={`mb-2 flex items-center justify-between gap-3 text-sm leading-[21px] text-[var(--color-text-primary)] ${className}`}>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5">
          <span className="text-[var(--color-text-global)]">{section}</span>
          <span aria-hidden="true" className="text-[var(--color-text-global)]">/</span>
          <span aria-current="page" className="text-[var(--color-text-global)] opacity-75">{title}</span>
        </nav>
        {topRight ?? (
          <FeedbackButton className="flex cursor-not-allowed items-center gap-1.5 font-medium text-[var(--color-text-disabled)]">
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            Give feedback
          </FeedbackButton>
        )}
      </div>
      <div className="mb-[22px] flex flex-wrap items-center justify-between gap-3">
        <h1 className={`text-[32px] font-normal leading-10 text-[var(--color-text-global)]`}>{title}</h1>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
    </>
  );
}

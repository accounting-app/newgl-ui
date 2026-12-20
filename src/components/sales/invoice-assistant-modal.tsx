"use client";

import { ChevronDown, CornerDownRight, Download, Maximize2, Mic, PanelLeftClose, Plus, SquareStack, ThumbsDown, ThumbsUp, X, Copy } from "lucide-react";

const SUGGESTIONS = ["Create an invoice for John Doe", "Upload a document to create an invoice", "Create multiple invoices from a spreadsheet"];

/**
 * The look of QuickBooks' "Create invoice (BETA)" assistant: a full-screen chat that guides invoice creation.
 * UI only for now. It needs an AI service wired in (the chat itself, reading uploaded documents and spreadsheets), so
 * nothing here sends anything and the button that opens it is switched off. See "Backlog" in UI_GAPS_PLAN.md.
 */
export function InvoiceAssistantModal({ onClose }: { onClose: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Invoice creation guide" className="fixed inset-0 z-[90] flex bg-[var(--color-container-background-primary)]">
      <aside className="hidden w-[160px] shrink-0 border-r border-[var(--color-divider-tertiary)] sm:block">
        <div className="flex h-[84px] items-center px-8"><PanelLeftClose className="h-6 w-6 text-[var(--color-text-global)]" aria-hidden="true" /></div>
        <div className="mt-6 flex h-12 items-center justify-end rounded-r-lg bg-[var(--color-container-background-accent)] pr-4"><span className="text-xl text-[var(--color-text-global)]">⋮</span></div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[84px] shrink-0 items-center justify-between border-b border-[var(--color-divider-tertiary)] px-10">
          <button type="button" className="flex items-center gap-2 text-xl text-[var(--color-text-global)]">Invoice creation guide <ChevronDown className="h-5 w-5" aria-hidden="true" /></button>
          <div className="flex items-center gap-8 text-[var(--color-text-global)]">
            <button type="button" aria-label="Exit full screen"><Maximize2 className="h-6 w-6" aria-hidden="true" /></button>
            <button type="button" aria-label="Close" onClick={onClose}><X className="h-7 w-7" aria-hidden="true" /></button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1190px] px-6 pb-10 pt-8 text-xl leading-9 text-[var(--color-text-global)]">
            <div className="flex justify-end"><span className="rounded-full bg-[var(--color-container-background-secondary,#eef0f3)] px-6 py-4 text-xl">Create an invoice</span></div>
            <button type="button" className="mt-10 text-xl font-medium text-[var(--color-text-primary)]">Show work ›</button>
            <p className="mt-10">Option A (fastest):</p>
            <ol className="mt-4 list-decimal space-y-2 pl-8">
              <li><b>Upload a document to create an invoice</b> – send a photo / PDF, and I&apos;ll turn it into a ready-to-review invoice.</li>
              <li><b>Upload a spreadsheet to create many invoices at once</b> – bulk invoicing from a spreadsheet.</li>
            </ol>
            <p className="mt-6">Option B: Tell me:</p>
            <ul className="mt-4 list-disc space-y-2 pl-8"><li>Customer name</li><li>Product / service details</li></ul>
            <p className="mt-6">Which customer should this invoice be for, and what are you billing them for?</p>
            <div className="mt-8 flex gap-5 text-[var(--color-text-global)]">
              {[ThumbsUp, ThumbsDown, Copy, Download].map((Icon, i) => <button key={i} type="button" aria-label="Feedback" className="rounded p-1"><Icon className="h-6 w-6" aria-hidden="true" /></button>)}
            </div>
            <div className="mt-8 flex flex-col items-start gap-4">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="inline-flex items-center gap-3 rounded-full bg-[var(--color-container-background-accent)] px-5 py-3 text-lg"><CornerDownRight className="h-5 w-5" aria-hidden="true" />{s}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="shrink-0 px-6 pb-4">
          <div className="mx-auto max-w-[1190px] rounded-[28px] border border-[var(--color-divider-tertiary)] px-7 py-6 shadow-sm">
            <p className="text-xl text-[var(--color-text-disabled)]">Ask anything</p>
            <div className="mt-8 flex items-center gap-5 text-[var(--color-text-global)]">
              <Plus className="h-6 w-6" aria-hidden="true" />
              <SquareStack className="h-6 w-6" aria-hidden="true" />
              <span className="flex items-center gap-3 rounded-lg bg-[#dce8f8] px-3 py-2 text-lg text-[#262a2e]"><span className="rounded bg-[#f9d6e8] px-2 py-0.5 text-base">New</span>Automations<X className="h-4 w-4" aria-hidden="true" /></span>
              <span className="ml-auto"><Mic className="h-6 w-6" aria-hidden="true" /></span>
            </div>
          </div>
          <p className="mt-4 text-center text-base text-[var(--color-text-primary)]">This assistant is a preview. It can&apos;t answer yet.</p>
        </div>
      </div>
    </div>
  );
}

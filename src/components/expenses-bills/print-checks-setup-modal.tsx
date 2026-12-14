"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { printHtml, transactionPrintHtml } from "@/lib/print/transaction-print";
import { MAX_CHECK_OFFSET_MM, sanitizeCheckSettings, type CheckPrintSettings } from "@/lib/print/check-settings";
import { useCheckSettings } from "@/lib/print/use-check-settings";
import { InputField } from "@/components/ui/input-field";
import type { Transaction } from "@/modules/accounting/domain/models";
import { localTodayIso } from "@/shared/utils/date";

const STEPS = ["Print sample", "Set up PDF reader", "Adjust alignment"];

// The 3-step "Print checks setup" wizard: pick the check type and print a sample, set the print dialog
// so nothing is scaled, then nudge the text until it lines up. The result is saved per company on the
// server and used every time a check is printed.
export function PrintChecksSetupModal({ companyName, onClose }: { companyName: string; onClose: () => void }) {
  const { toast } = useToast();
  const [stepIndex, setStep] = useState(0);
  const [saved, saveSettings, hydrated] = useCheckSettings(companyName);
  // Only what was changed here; the rest shows what is saved, which may arrive after the window opens.
  const [changed, setChanged] = useState<{ checkType?: CheckPrintSettings["checkType"]; x?: string; y?: string }>({});
  const checkType = changed.checkType ?? saved.checkType;
  const offsetX = changed.x ?? String(saved.offsetXmm);
  const offsetY = changed.y ?? String(saved.offsetYmm);
  const setCheckType = (checkType: "voucher" | "standard") => setChanged((c) => ({ ...c, checkType }));
  const setOffsetX = (x: string) => setChanged((c) => ({ ...c, x }));
  const setOffsetY = (y: string) => setChanged((c) => ({ ...c, y }));
  const current = sanitizeCheckSettings({ checkType, offsetXmm: offsetX, offsetYmm: offsetY });

  // Made-up data, marked as a sample, to check how text lines up on paper.
  function printSample() {
    const sample = {
      type: "CHECK",
      transactionDate: localTodayIso(),
      referenceNumber: "0000",
      payee: "SAMPLE - NOT A REAL CHECK",
      memo: "Alignment sample",
      postings: [
        { accountId: "sample", type: "DEBIT", amount: 123.45 },
        { accountId: "bank", type: "CREDIT", amount: 123.45 }
      ]
    } as unknown as Transaction;
    printHtml(transactionPrintHtml(sample, [], companyName, "check", new Map(), current));
  }

  function finish() {
    saveSettings(current);
    toast({ variant: "success", title: "Check printing set up", description: "Your check type and alignment are saved for this company." });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--color-container-background-primary)]">
      <div className="flex items-center justify-between border-b border-[var(--color-divider-tertiary)] px-6 py-3">
        <h2 className="text-xl font-semibold text-[var(--color-text-global)]">Print checks setup</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-3 border-b border-[var(--color-divider-tertiary)] px-6 py-4">
        {STEPS.map((step, index) => (
          <div key={step} className="flex items-center gap-3">
            <div className="flex flex-col items-center gap-1">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                  index === stepIndex ? "bg-[var(--color-ui-primary)] text-white" : "border border-[var(--color-divider-tertiary)] text-[var(--color-text-disabled)]"
                }`}
              >
                {index + 1}
              </span>
              <span className={`text-xs uppercase tracking-wide ${index === stepIndex ? "text-[var(--color-text-global)]" : "text-[var(--color-text-disabled)]"}`}>{step}</span>
            </div>
            {index < STEPS.length - 1 ? <span className="h-px w-16 bg-[var(--color-divider-tertiary)]" /> : null}
          </div>
        ))}
      </div>

      <div className="flex flex-1 overflow-y-auto px-8 py-8">
        <div className="flex-1">
          {stepIndex === 0 ? (
            <>
          <h3 className="mb-6 text-lg font-semibold text-[var(--color-text-global)]">Select a check type and print a sample</h3>

          <div className="mb-6 flex items-start gap-4">
            <span className="pt-1 text-sm text-[var(--color-icon-secondary)]">a</span>
            <div>
              <p className="mb-2 text-sm text-[var(--color-text-primary)]">Select the type of checks you use:</p>
              <div className="flex gap-6">
                <label className="flex items-center gap-2 text-sm text-[var(--color-text-global)]">
                  <input type="radio" name="check-type" checked={checkType === "voucher"} onChange={() => setCheckType("voucher")} />
                  Voucher
                </label>
                <label className="flex items-center gap-2 text-sm text-[var(--color-text-global)]">
                  <input type="radio" name="check-type" checked={checkType === "standard"} onChange={() => setCheckType("standard")} />
                  Standard
                </label>
              </div>
              <p className="mt-2 text-sm text-[var(--color-text-primary)]">
                You can order{" "}
                <span title="Ordering needs a check-printing partner, set up later" className="text-[var(--color-text-disabled)]">
                  checks
                </span>
                .
              </p>
            </div>
          </div>

          <div className="mb-6 flex items-start gap-4">
            <span className="text-sm text-[var(--color-icon-secondary)]">b</span>
            <p className="text-sm text-[var(--color-text-primary)]">Load blank paper in your printer.</p>
          </div>

          <div className="mb-6 flex items-start gap-4">
            <span className="text-sm text-[var(--color-icon-secondary)]">c</span>
            <div>
              <Button variant="secondary" onClick={printSample}>
                View preview and print sample
              </Button>
              <p className="mt-2 text-xs text-[var(--color-text-disabled)]">NOTE: The setup preview will show sample data and not real cheque data.</p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <span className="text-sm text-[var(--color-icon-secondary)]">d</span>
            <p className="text-sm text-[var(--color-text-primary)]">Place the sample on top of a blank check page. Hold them both up to the light.</p>
          </div>
            </>
          ) : stepIndex === 1 ? (
            <>
              <h3 className="mb-6 text-lg font-semibold text-[var(--color-text-global)]">Set up your print dialog</h3>
              <p className="mb-4 text-sm text-[var(--color-text-primary)]">Checks print from your browser, so the browser must not shrink or move the page. In the print dialog that opens:</p>
              <ol className="list-decimal space-y-2 pl-6 text-sm text-[var(--color-text-primary)]">
                <li>Choose your check printer and Letter (8.5 x 11 in) paper.</li>
                <li>Set Scale to 100% (or &quot;Actual size&quot;). Do not use &quot;Fit to page&quot;.</li>
                <li>Set Margins to None or Default, and turn off Headers and footers.</li>
                <li>Print on blank paper first, then go to the next step.</li>
              </ol>
              <div className="mt-6"><Button variant="secondary" onClick={printSample}>Print a sample to test these settings</Button></div>
            </>
          ) : (
            <>
              <h3 className="mb-6 text-lg font-semibold text-[var(--color-text-global)]">Adjust alignment</h3>
              <p className="mb-4 text-sm text-[var(--color-text-primary)]">Hold the sample over a real check against the light. Move the print right or down with positive numbers, left or up with negative numbers (up to {MAX_CHECK_OFFSET_MM} mm).</p>
              <div className="flex gap-4">
                <div className="w-44"><InputField label="Move right (mm)" type="number" step="0.5" value={offsetX} onChange={(event) => setOffsetX(event.target.value)} /></div>
                <div className="w-44"><InputField label="Move down (mm)" type="number" step="0.5" value={offsetY} onChange={(event) => setOffsetY(event.target.value)} /></div>
              </div>
              <div className="mt-6"><Button variant="secondary" onClick={printSample}>Print sample with these settings</Button></div>
            </>
          )}
        </div>

        <div className="w-[340px] shrink-0 self-start rounded-lg bg-[var(--color-container-background-accent)] p-5">
          <p className="mb-3 rounded bg-[var(--color-ui-primary)] px-3 py-1.5 text-sm font-semibold text-white">Why do this?</p>
          <p className="text-sm text-[var(--color-text-primary)]">
            Print a sample on blank paper to see if text lines up correctly on preprinted checks. If you need to make adjustments, you won&apos;t waste any of your actual checks.
          </p>
          <p className="mt-3 text-sm text-[var(--color-text-primary)]">Tip! Most users have the best experience printing from a Chrome browser.</p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[var(--color-divider-tertiary)] px-6 py-3">
        <button type="button" onClick={onClose} className="text-sm font-medium text-[var(--color-link-action)] hover:underline">
          Cancel
        </button>
        {stepIndex > 0 ? <Button variant="secondary" onClick={() => setStep(stepIndex - 1)}>Back</Button> : null}
        <div className="flex items-center gap-3">
          {stepIndex < 2 ? (
            <Button onClick={() => setStep(stepIndex + 1)}>Continue</Button>
          ) : (
            <>
              <span className="text-sm text-[var(--color-text-primary)]">Are the fields lined up properly?</span>
              <Button onClick={finish} disabled={!hydrated}>Yes, I&apos;m finished with setup</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

export const CLEANUP_INTRO_HIDDEN_KEY = "newgl:chart-cleanup-intro-hidden";

// "Start cleanup session": QBO asks first. The note below says what the session is, then Continue opens the review.
export function ChartCleanupIntroModal({ open, onCancel, onContinue }: { open: boolean; onCancel: () => void; onContinue: (hideNextTime: boolean) => void }) {
  const [hideNextTime, setHideNextTime] = useState(false);
  return (
    <Modal open={open} onClose={onCancel} size="md" hideHeader>
      <div className="px-2 pb-2 pt-4">
        <h2 className="text-3xl text-[var(--color-text-global)]">Ready to review your chart of accounts?</h2>
        <p className="mt-6 text-lg text-[var(--color-text-primary)]">If you&apos;re new to accounting, we recommend doing cleanups with your accountant or an experienced bookkeeper.</p>
        <div className="mt-6 flex gap-3 rounded-md border border-[var(--color-divider-tertiary)] bg-[var(--color-action-passive-subtle-hover)] p-4 text-base text-[var(--color-text-primary)]">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-action-standard)]" aria-hidden="true" />
          <p>
            <b>It&apos;s safe to continue.</b>{" "}
            You&apos;ll be able to review and approve every change before anything is applied.
          </p>
        </div>
        <label className="mt-6 flex items-center gap-3 text-lg text-[var(--color-text-global)]">
          <input type="checkbox" className="qbo-checkbox" checked={hideNextTime} onChange={(e) => setHideNextTime(e.target.checked)} />
          Don&apos;t show this message again
        </label>
        <div className="mt-6 flex items-center justify-between border-t border-[var(--color-divider-tertiary)] pt-6">
          <button type="button" onClick={onCancel} className="text-lg font-medium text-[var(--color-text-global)] hover:underline">
            Cancel
          </button>
          <Button onClick={() => onContinue(hideNextTime)}>Continue to review</Button>
        </div>
      </div>
    </Modal>
  );
}

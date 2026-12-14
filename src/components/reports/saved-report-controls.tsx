"use client";

import { useCompanyData } from "@/lib/local-store/use-company-data";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Textarea } from "@/components/ui/textarea";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey } from "@/lib/local-store/use-local-collection";
import { removeReport, reportsOfType, saveReport, type SavedReport } from "@/lib/reports/saved-reports";

/**
 * Save As, Run Presets and Add note for the reports that have their own header. Same storage as the
 * main reports (per company, in this browser). Leave out `state` for a report with nothing to save.
 */
export function SavedReportControls<S>({ reportType, state, onRun }: { reportType: string; state?: S; onRun?: (state: S) => void }) {
  const { activeCompany } = useCompany();
  const key = (domain: string) => (activeCompany ? companyScopedKey(activeCompany.name, domain) : `newgl:phase1:pending:${domain}`);
  const [saved, setSaved] = useCompanyData<SavedReport<S>[]>(key("saved-reports"), []);
  const [notes, setNotes] = useCompanyData<Record<string, string>>(key("report-notes"), {});
  const [open, setOpen] = useState<"save" | "presets" | null>(null);
  const [name, setName] = useState("");
  const [showNote, setShowNote] = useState(false);
  const presets = reportsOfType(saved, reportType);
  const note = notes[reportType] ?? "";

  return (
    <div className="no-print relative flex flex-wrap items-center gap-2 print:hidden">
      {state !== undefined && onRun ? (
        <>
          <Button variant="secondary" size="sm" aria-expanded={open === "presets"} onClick={() => setOpen(open === "presets" ? null : "presets")}>Run Presets</Button>
          <Button variant="secondary" size="sm" aria-expanded={open === "save"} onClick={() => setOpen(open === "save" ? null : "save")}>Save As</Button>
        </>
      ) : null}
      <Button variant="secondary" size="sm" aria-expanded={showNote} onClick={() => setShowNote((value) => !value)}>{note ? "Edit note" : "Add note"}</Button>

      {open ? (
        <div className="absolute right-0 top-10 z-20 w-72 rounded border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] p-3 text-sm shadow-lg">
          {open === "presets" ? (
            presets.length === 0 ? (
              <p className="text-[var(--color-icon-secondary)]">No saved versions of this report yet. Use Save As.</p>
            ) : (
              presets.map((preset) => (
                <div key={preset.id} className="flex items-center justify-between py-1">
                  <button type="button" className="flex-1 text-left text-[var(--color-link-action)] hover:underline" onClick={() => { onRun?.(preset.state); setOpen(null); }}>{preset.name}</button>
                  <button type="button" aria-label={`Delete ${preset.name}`} className="text-xs text-[var(--color-icon-secondary)] hover:underline" onClick={() => setSaved((current) => removeReport(current, preset.id))}>Delete</button>
                </div>
              ))
            )
          ) : (
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim() || state === undefined) return;
                setSaved((current) => saveReport(current, { name, reportType, state }, crypto.randomUUID(), new Date().toISOString()));
                setName("");
                setOpen(null);
              }}
            >
              <InputField label="Name this version" value={name} onChange={(event) => setName(event.target.value)} autoFocus />
              <Button type="submit" variant="primary" size="sm" disabled={!name.trim()}>Save</Button>
            </form>
          )}
        </div>
      ) : null}

      {showNote || note ? (
        <div className="w-full">
          {showNote ? (
            <Textarea label="Report note" rows={3} value={note} onChange={(event) => setNotes((current) => ({ ...current, [reportType]: event.target.value }))} />
          ) : null}
        </div>
      ) : null}
      {note && !showNote ? <p className="w-full whitespace-pre-wrap text-sm text-[var(--color-text-primary)] print:block">{note}</p> : null}
    </div>
  );
}

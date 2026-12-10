"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { addFavorite, removeVehicle, type MileageSettings } from "@/lib/mileage/mileage-settings";
import { parseTripsCsv } from "@/lib/mileage/trips-csv";
import type { CreateMileageEntryInput } from "@/lib/services/mileage-service";

const ROW = "flex items-center justify-between gap-3 border-b border-[var(--color-divider-tertiary)] py-2 text-sm text-[var(--color-text-global)]";

type SettingsProps = { settings: MileageSettings; onChange: (next: MileageSettings) => void; onClose: () => void };

export function ManageVehiclesModal({ settings, onChange, onClose }: SettingsProps) {
  const [name, setName] = useState("");
  const add = () => {
    const text = name.trim();
    if (!text) return;
    onChange({ ...settings, vehicles: [...settings.vehicles, { id: crypto.randomUUID(), name: text }] });
    setName("");
  };
  return (
    <Modal open onClose={onClose} title="Manage vehicles" size="sm">
      <p className="mb-2 text-xs">The primary vehicle is the one shown on the dashboard and on every trip.</p>
      <div>
        {settings.vehicles.map((v) => (
          <div key={v.id} className={ROW}>
            <label className="flex items-center gap-2">
              <input type="radio" name="primary-vehicle" checked={settings.primaryVehicleId === v.id} onChange={() => onChange({ ...settings, primaryVehicleId: v.id })} />
              {v.name}
            </label>
            <button type="button" aria-label={`Remove ${v.name}`} disabled={settings.vehicles.length <= 1} title={settings.vehicles.length <= 1 ? "Keep at least one vehicle" : undefined} onClick={() => onChange(removeVehicle(settings, v.id))} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)] disabled:opacity-40">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-end gap-2">
        <div className="flex-1"><InputField label="New vehicle" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} /></div>
        <Button variant="secondary" onClick={add} disabled={!name.trim()}>Add</Button>
      </div>
      <div className="mt-4 flex justify-end"><Button variant="primary" onClick={onClose}>Done</Button></div>
    </Modal>
  );
}

export function ManageLocationsModal({ settings, onChange, onClose }: SettingsProps) {
  const [place, setPlace] = useState("");
  const add = () => {
    onChange(addFavorite(settings, place));
    setPlace("");
  };
  return (
    <Modal open onClose={onClose} title="Manage favorite locations" size="sm">
      <p className="mb-2 text-xs">Favorite places are offered when you type a start or end point.</p>
      {settings.favoriteLocations.length === 0 ? <p className="py-3 text-sm">No favorite locations yet.</p> : null}
      {settings.favoriteLocations.map((p) => (
        <div key={p} className={ROW}>
          <span>{p}</span>
          <button type="button" aria-label={`Remove ${p}`} onClick={() => onChange({ ...settings, favoriteLocations: settings.favoriteLocations.filter((x) => x !== p) })} className="text-[var(--color-icon-secondary)] hover:text-[var(--color-text-global)]">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
      <div className="mt-4 flex items-end gap-2">
        <div className="flex-1"><InputField label="New location" placeholder="Address or place name" value={place} onChange={(e) => setPlace(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} /></div>
        <Button variant="secondary" onClick={add} disabled={!place.trim()}>Add</Button>
      </div>
      <div className="mt-4 flex justify-end"><Button variant="primary" onClick={onClose}>Done</Button></div>
    </Modal>
  );
}

export function MileageRulesModal({ settings, onChange, onClose }: SettingsProps) {
  const [rate, setRate] = useState(String(settings.ratePerMile));
  const value = Number(rate);
  const valid = rate.trim() !== "" && Number.isFinite(value) && value >= 0;
  return (
    <Modal open onClose={onClose} title="Manage mileage rules" size="sm">
      <InputField label="Rate per mile ($)" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))} />
      <p className="mt-2 text-xs">New trips use this rate. Trips already logged keep the rate they were saved with.</p>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!valid} onClick={() => { onChange({ ...settings, ratePerMile: value }); onClose(); }}>Save</Button>
      </div>
    </Modal>
  );
}

export function ImportTripsModal({ ratePerMile, onImport, onClose }: { ratePerMile: number; onImport: (trips: CreateMileageEntryInput[]) => Promise<void>; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<{ trips: CreateMileageEntryInput[]; errors: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  async function read(file: File | undefined) {
    if (!file) return;
    setResult(parseTripsCsv(await file.text(), ratePerMile));
  }
  return (
    <Modal open onClose={onClose} title="Import trips" size="sm">
      <p className="mb-3 text-sm">Choose a CSV file with the columns Date and Miles, and optionally Type (Business or Personal), Start point, End point, Purpose and Rate per mile. A file from Download my trips works.</p>
      <input ref={fileRef} type="file" accept=".csv,text/csv" aria-label="Trips CSV file" onChange={(e) => void read(e.target.files?.[0])} className="text-sm" />
      {result ? (
        <div className="mt-4 text-sm">
          <p className="font-medium text-[var(--color-text-global)]">{result.trips.length} trip{result.trips.length === 1 ? "" : "s"} ready to import</p>
          {result.errors.length > 0 ? (
            <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5 text-[var(--color-negative)]">
              {result.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}
              {result.errors.length > 20 ? <li>and {result.errors.length - 20} more</li> : null}
            </ul>
          ) : null}
          {result.errors.length > 0 && result.trips.length > 0 ? <p className="mt-2 text-xs">The rows with problems are skipped.</p> : null}
        </div>
      ) : null}
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!result || result.trips.length === 0 || busy}
          onClick={async () => {
            if (!result) return;
            setBusy(true);
            try {
              await onImport(result.trips);
              onClose();
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Importing..." : "Import"}
        </Button>
      </div>
    </Modal>
  );
}

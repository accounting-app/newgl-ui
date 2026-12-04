"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { IconButton } from "@/components/ui/icon-button";
import { InputField } from "@/components/ui/input-field";
import { useCustomFields } from "@/lib/hooks/use-contact-records";
import { MAX_CUSTOM_FIELDS, type CustomFieldKind } from "@/lib/services/contact-records-service";

/**
 * The company's custom fields for one kind of contact: a text box for each, with the value kept on the contact.
 * Fields are defined here too (up to three, as in QuickBooks), renamed with the pencil and removed with the bin,
 * which also clears their values on every contact.
 */
export function CustomFieldsSection({ kind, values, onChange }: { kind: CustomFieldKind; values: Record<string, string>; onChange: (values: Record<string, string>) => void }) {
  const { fields, hydrated, add, rename, remove } = useCustomFields(kind);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const noun = kind === "CUSTOMER" ? "customers" : "vendors";

  async function addField() {
    if (newName.trim() === "") return;
    if (await add(newName.trim())) {
      setNewName("");
      setAdding(false);
    }
  }
  async function removeField(id: string, name: string) {
    const yes = await requestConfirmation({ warning: true, title: "Remove custom field", message: `Remove "${name}"? Its value is cleared on every ${kind === "CUSTOMER" ? "customer" : "vendor"}.`, confirmLabel: "Yes", cancelLabel: "No" });
    if (!yes) return;
    if (await remove(id)) {
      const { [id]: _removed, ...rest } = values;
      onChange(rest);
    }
  }

  if (!hydrated) return <p className="text-sm text-[var(--color-icon-secondary)]">Loading…</p>;
  return (
    <div>
      {fields.length === 0 && !adding ? <p className="mb-3 text-sm text-[var(--color-icon-secondary)]">No custom fields yet. They are shared by all {noun}.</p> : null}
      <div className="grid grid-cols-2 gap-4">
        {fields.map((field) =>
          renaming?.id === field.id ? (
            <div key={field.id} className="flex items-end gap-2">
              <div className="flex-1"><InputField label="Field name" value={renaming.name} maxLength={60} onChange={(e) => setRenaming({ id: field.id, name: e.target.value })} autoFocus /></div>
              <Button variant="primary" disabled={renaming.name.trim() === ""} onClick={async () => { if (await rename(field.id, renaming.name.trim())) setRenaming(null); }}>Save</Button>
              <Button variant="secondary" onClick={() => setRenaming(null)}>Cancel</Button>
            </div>
          ) : (
            <div key={field.id} className="flex items-end gap-1">
              <div className="flex-1"><InputField label={field.name} value={values[field.id] ?? ""} maxLength={200} onChange={(e) => onChange({ ...values, [field.id]: e.target.value })} /></div>
              <IconButton icon={Pencil} label={`Rename ${field.name}`} size="sm" onClick={() => setRenaming({ id: field.id, name: field.name })} />
              <IconButton icon={Trash2} label={`Remove ${field.name}`} size="sm" onClick={() => void removeField(field.id, field.name)} />
            </div>
          )
        )}
      </div>
      {adding ? (
        <div className="mt-4 flex max-w-[420px] items-end gap-2">
          <div className="flex-1"><InputField label="New custom field name" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} autoFocus /></div>
          <Button variant="primary" disabled={newName.trim() === ""} onClick={() => void addField()}>Add</Button>
          <Button variant="secondary" onClick={() => { setAdding(false); setNewName(""); }}>Cancel</Button>
        </div>
      ) : fields.length < MAX_CUSTOM_FIELDS ? (
        <button type="button" onClick={() => setAdding(true)} className="mt-4 text-base text-[var(--color-link-action)] hover:underline">+ Add custom field</button>
      ) : (
        <p className="mt-3 text-xs text-[var(--color-icon-secondary)]">You can have up to {MAX_CUSTOM_FIELDS} custom fields for {noun}.</p>
      )}
    </div>
  );
}

"use client";

import { keepShiftClick, useRangeSelect } from "@/lib/range-select";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PAGE_TITLE_CLASS } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast/toast-context";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import { updateBody } from "@/lib/accounting/find-replace";
import { downloadCsv } from "@/lib/export/list-export";
import { createTrackingItem, deleteTrackingItem, listTrackingItems, updateTrackingItem, type TrackingItem, type TrackingKind } from "@/lib/services/tracking-lists-service";

const WORDS = { class: { one: "class", many: "Classes" }, location: { one: "location", many: "Locations" } } as const;
const parentOf = (name: string) => (name.includes(":") ? name.slice(0, name.lastIndexOf(":")) : "");
const leafOf = (name: string) => name.slice(name.lastIndexOf(":") + 1);
const depthOf = (name: string) => name.split(":").length - 1;

// RIGHTTOOL #216 Batch Edit/Import Classes & Locations
/** QuickBooks' Classes and Locations lists, with RightTool's batch edit and import: tick rows to make them inactive or move them under another item. */
export function TrackingListPage({ kind }: { kind: TrackingKind }) {
  const word = WORDS[kind];
  const { toast } = useToast();
  const [items, setItems] = useState<TrackingItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const tickItem = useRangeSelect(() => visible.map((i) => i.id), setSelected);
  const [editing, setEditing] = useState<"new" | TrackingItem | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await listTrackingItems(kind));
    } catch {
      toast({ variant: "error", title: `Could not load ${word.many.toLowerCase()}` });
    } finally {
      setLoaded(true);
    }
  }, [kind, toast, word.many]);
  useEffect(() => { void refresh(); }, [refresh]);

  const visible = useMemo(() => items.filter((i) => showInactive || i.active), [items, showInactive]);
  const picked = items.filter((i) => selected.has(i.id));
  const toggle = (id: string) => setSelected((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  async function setActive(list: TrackingItem[], active: boolean) {
    let done = 0;
    for (const i of list) { try { await updateTrackingItem(kind, i.id, { active }); done += 1; } catch { /* counted below */ } }
    await refresh();
    setSelected(new Set());
    toast(done === list.length ? { variant: "success", title: `${done} ${active ? "made active" : "made inactive"}` } : { variant: "error", title: `Updated ${done} of ${list.length}` });
  }
  async function remove(item: TrackingItem) {
    const ok = await requestConfirmation({ title: `Delete this ${word.one}?`, message: `Transactions that already use "${item.name}" keep the name. It just won't be offered in lists any more.`, confirmLabel: "Delete", cancelLabel: "Cancel", warning: true });
    if (!ok) return;
    try { await deleteTrackingItem(kind, item.id); await refresh(); toast({ variant: "success", title: `${word.one[0].toUpperCase()}${word.one.slice(1)} deleted` }); }
    catch (err) { toast({ variant: "error", title: "Could not delete", description: err instanceof Error ? err.message : undefined }); }
  }

  return (
    <div className="px-8 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>{word.many}</h1>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setImportOpen(true)}>Import</Button>
          <Button variant="secondary" disabled={items.length === 0} onClick={() => downloadCsv({ title: word.many, columns: ["Name", "Parent", "Active"], rows: items.map((i) => [leafOf(i.name), parentOf(i.name), i.active ? "Yes" : "No"]) }, word.many.toLowerCase())}>Export</Button>
          <Button variant="primary" onClick={() => setEditing("new")}>New {word.one}</Button>
        </div>
      </div>
      <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Include inactive</label>
      {picked.length > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-accent)] px-3 py-2 text-sm">
          <span className="font-medium">{picked.length} selected</span>
          <Button size="sm" variant="secondary" onClick={() => setBatchOpen(true)}>Batch edit</Button>
          <Button size="sm" variant="secondary" onClick={() => setMergeOpen(true)}>Merge into...</Button>
          <Button size="sm" variant="secondary" onClick={() => void setActive(picked, false)}>Make inactive</Button>
          {showInactive ? <Button size="sm" variant="secondary" onClick={() => void setActive(picked, true)}>Make active</Button> : null}
          <button type="button" onClick={() => setSelected(new Set())} className="text-[var(--color-link-action)] hover:underline">Clear</button>
        </div>
      ) : null}
      <table className="w-full border-collapse text-base text-[var(--color-text-global)]">
        <thead>
          <tr className="border-b-2 border-[var(--color-divider-tertiary)] text-left text-sm font-semibold uppercase">
            <th className="w-12 px-4 py-3"><input type="checkbox" aria-label="Select all" checked={visible.length > 0 && visible.every((i) => selected.has(i.id))} onChange={(e) => setSelected(e.target.checked ? new Set(visible.map((i) => i.id)) : new Set())} /></th>
            <th className="px-4 py-3">Name</th>
            <th className="w-40 px-4 py-3">Status</th>
            <th className="w-48 px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((i) => (
            <tr key={i.id} className="border-b border-[var(--color-divider-tertiary)]">
              <td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${i.name}`} checked={selected.has(i.id)} onMouseDown={keepShiftClick} onChange={(e) => tickItem(i.id, e.target.checked, e)} /></td>
              <td className="px-4 py-3" style={{ paddingLeft: 16 + depthOf(i.name) * 24 }}>{depthOf(i.name) > 0 ? leafOf(i.name) : i.name}</td>
              <td className="px-4 py-3">{i.active ? "Active" : "Inactive"}</td>
              <td className="px-4 py-3 text-right">
                <button type="button" onClick={() => setEditing(i)} className="pr-3 text-[var(--color-link-action)] hover:underline">Edit</button>
                <button type="button" onClick={() => void setActive([i], !i.active)} className="pr-3 text-[var(--color-link-action)] hover:underline">{i.active ? "Make inactive" : "Make active"}</button>
                <button type="button" onClick={() => void remove(i)} className="text-[var(--color-link-action)] hover:underline">Delete</button>
              </td>
            </tr>
          ))}
          {loaded && visible.length === 0 ? <tr><td colSpan={4} className="px-4 py-10 text-center text-[var(--color-text-primary)]">No {word.many.toLowerCase()} yet. Select New {word.one} to add one, or Import a list.</td></tr> : null}
        </tbody>
      </table>
      {editing ? <ItemModal kind={kind} items={items} item={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await refresh(); }} /> : null}
      {mergeOpen ? <MergeModal kind={kind} items={items} picked={picked} onClose={() => setMergeOpen(false)} onDone={async () => { setMergeOpen(false); setSelected(new Set()); await refresh(); }} /> : null}
      {batchOpen ? <BatchModal kind={kind} items={items} picked={picked} onClose={() => setBatchOpen(false)} onDone={async () => { setBatchOpen(false); setSelected(new Set()); await refresh(); }} /> : null}
      {importOpen ? <ImportModal kind={kind} onClose={() => setImportOpen(false)} onDone={async (n) => { setImportOpen(false); await refresh(); toast({ variant: "success", title: `${n} ${n === 1 ? word.one : word.many.toLowerCase()} added` }); }} /> : null}
    </div>
  );
}

function ItemModal({ kind, items, item, onClose, onSaved }: { kind: TrackingKind; items: TrackingItem[]; item?: TrackingItem; onClose: () => void; onSaved: () => Promise<void> }) {
  const word = WORDS[kind];
  const [name, setName] = useState(item ? leafOf(item.name) : "");
  const [parent, setParent] = useState(item ? parentOf(item.name) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const trimmed = name.trim();
  const parents = items.filter((i) => !item || (i.name !== item.name && !i.name.startsWith(`${item.name}:`))).map((i) => ({ value: i.name, label: i.name }));
  async function save() {
    setSaving(true);
    setError("");
    const full = parent ? `${parent}:${trimmed}` : trimmed;
    try {
      if (item) { if (full !== item.name) await updateTrackingItem(kind, item.id, { name: full }); }
      else await createTrackingItem(kind, full);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setSaving(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={item ? `Edit ${word.one}` : `New ${word.one}`} size="md">
      <InputField label="Name" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && trimmed && !trimmed.includes(":")) void save(); }} />
      {trimmed.includes(":") ? <p className="mt-1 text-sm text-[var(--color-negative)]">A name can't contain a colon. Use the parent field instead.</p> : null}
      <div className="mt-4"><Select label={`Parent ${word.one} (optional)`} value={parent} onChange={setParent} options={[{ value: "", label: "None" }, ...parents]} placeholder="None" allowCustomValue={false} menuInPortal /></div>
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!trimmed || trimmed.includes(":") || saving} onClick={() => void save()}>{saving ? "Saving..." : "Save"}</Button></div>
    </Modal>
  );
}

/** Moves every ticked item under one parent (or to the top level). */
function BatchModal({ kind, items, picked, onClose, onDone }: { kind: TrackingKind; items: TrackingItem[]; picked: TrackingItem[]; onClose: () => void; onDone: () => Promise<void> }) {
  const word = WORDS[kind];
  const [parent, setParent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pickedNames = new Set(picked.map((p) => p.name));
  const options = items.filter((i) => !picked.some((p) => i.name === p.name || i.name.startsWith(`${p.name}:`))).map((i) => ({ value: i.name, label: i.name }));
  async function apply() {
    setBusy(true);
    setError("");
    // Top-most first so a moved parent carries its ticked children along instead of colliding with them.
    const roots = picked.filter((p) => !pickedNames.has(parentOf(p.name)));
    let done = 0;
    for (const p of roots) {
      const target = parent === "__top" ? leafOf(p.name) : `${parent}:${leafOf(p.name)}`;
      if (target === p.name) continue;
      try { await updateTrackingItem(kind, p.id, { name: target }); done += 1; }
      catch (err) { setError(`${done} moved, then "${p.name}" failed: ${err instanceof Error ? err.message : "error"}`); setBusy(false); return; }
    }
    await onDone();
  }
  return (
    <Modal open onClose={onClose} title={`Batch edit ${picked.length} ${word.many.toLowerCase()}`} size="md">
      <Select label={`Move under`} value={parent} onChange={setParent} options={[{ value: "__top", label: `No parent (top level)` }, ...options]} placeholder="Choose where to move them" allowCustomValue={false} menuInPortal />
      <p className="mt-3 text-sm text-[var(--color-text-primary)]">Sub-items travel with the item they belong to. Transactions already saved keep the name they were saved with.</p>
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!parent || busy} onClick={() => void apply()}>{busy ? "Moving..." : "Apply"}</Button></div>
    </Modal>
  );
}

/** One name per line; "Parent:Child" nests. Parents named that don't exist yet are created first. */
function ImportModal({ kind, onClose, onDone }: { kind: TrackingKind; onClose: () => void; onDone: (added: number) => Promise<void> }) {
  const word = WORDS[kind];
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    const existing = new Set((await listTrackingItems(kind)).map((i) => i.name.toLowerCase()));
    const wanted = new Set<string>();
    for (const raw of text.split(/\r?\n/)) {
      const parts = raw.split(":").map((p) => p.trim()).filter(Boolean);
      for (let n = 1; n <= parts.length; n++) wanted.add(parts.slice(0, n).join(":"));
    }
    const todo = [...wanted].filter((n) => !existing.has(n.toLowerCase())).sort((a, b) => depthOf(a) - depthOf(b));
    let added = 0;
    for (const name of todo) {
      try { await createTrackingItem(kind, name); added += 1; }
      catch (err) { setError(`${added} added, then "${name}" failed: ${err instanceof Error ? err.message : "error"}`); setBusy(false); if (added) await onDone(added); return; }
    }
    await onDone(added);
  }
  return (
    <Modal open onClose={onClose} title={`Import ${word.many.toLowerCase()}`} size="md">
      <Textarea label={`One ${word.one} per line`} value={text} onChange={(e) => setText(e.target.value)} rows={8} />
      <p className="mt-2 text-sm text-[var(--color-text-primary)]">Use Parent:Child for nested ones. Names that already exist are skipped.</p>
      {error ? <p role="alert" className="mt-3 text-sm text-[var(--color-negative)]">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!text.trim() || busy} onClick={() => void run()}>{busy ? "Importing..." : "Import"}</Button></div>
    </Modal>
  );
}

/** Merge: every transaction that uses a ticked name is changed to the target's name (text on the lines only, never amounts), then the ticked items are removed from the list. */
function MergeModal({ kind, items, picked, onClose, onDone }: { kind: TrackingKind; items: TrackingItem[]; picked: TrackingItem[]; onClose: () => void; onDone: () => Promise<void> }) {
  const { toast } = useToast();
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const options = items.filter((i) => i.active && !picked.some((p) => p.id === i.id)).map((i) => ({ value: i.id, label: i.name }));
  async function run() {
    const to = items.find((i) => i.id === target);
    if (!to) return;
    const ok = await requestConfirmation({ title: `Merge ${picked.length} into "${to.name}"?`, message: `Transactions using ${picked.map((p) => `"${p.name}"`).join(", ")} are changed to "${to.name}", and the merged ${picked.length === 1 ? "item is" : "items are"} removed. This can't be undone.`, confirmLabel: "Merge", cancelLabel: "Cancel", warning: true });
    if (!ok) return;
    setBusy(true);
    try {
      const names = new Set(picked.map((p) => p.name));
      const svc = getServiceContainer().transactionService;
      const txns = await svc.listTransactions({ status: "POSTED" });
      let changed = 0;
      for (const t of txns) {
        if (t.reversedAt) continue;
        const swap = (d?: Record<string, string>) => (d && names.has(d[kind] ?? "") ? { ...d, [kind]: to.name } : d);
        const hit = swap(t.details) !== t.details || t.postings.some((p) => swap(p.details) !== p.details);
        if (!hit) continue;
        const body = updateBody(t, []);
        await svc.updateTransaction(t.id, { ...body, details: swap(t.details), postings: t.postings.map((p) => ({ ...p, details: swap(p.details) })) } as never);
        changed += 1;
      }
      for (const p of picked) await deleteTrackingItem(kind, p.id);
      toast({ variant: "success", title: `Merged. ${changed} transaction${changed === 1 ? "" : "s"} updated` });
      await onDone();
    } catch (err) {
      toast({ variant: "error", title: "Could not merge", description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={`Merge ${picked.length} selected`} size="md">
      <p className="mb-3 text-sm text-[var(--color-text-primary)]">Everything that uses the ticked names will use the one you pick instead.</p>
      <Select label="Merge into" value={target} onChange={setTarget} options={options} placeholder="Choose one" allowCustomValue={false} menuInPortal />
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!target || busy} onClick={() => void run()}>{busy ? "Merging..." : "Merge"}</Button></div>
    </Modal>
  );
}

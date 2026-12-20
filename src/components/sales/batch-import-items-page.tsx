"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, X } from "lucide-react";
import { FullScreenFormShell, leaveFormPage } from "@/components/accounting/full-screen-form-shell";
import { useSalesData } from "@/components/sales/use-sales-data";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { useVendors } from "@/lib/hooks/use-vendors";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { CreateProductInput } from "@/lib/services/products-services-service";
import type { Account } from "@/modules/accounting/domain/models";
import { tokenizeCsvText } from "@/modules/accounting/domain/parse-csv";

const COLUMNS = ["Product/Service name*", "Category", "Item type*", "SKU", "Sales description", "Sales price/rate", "Income account", "Purchase description", "Purchase cost", "Expense account", "Preferred Vendor", "Quantity on hand", "Reorder point", "Inventory asset account"] as const;
// The file QuickBooks exports names a few columns differently; those headers load into the same columns.
const ALIASES: Record<string, number> = { "price": 5, "cost": 8, "quantity on hand": 11, "reorder point": 12, "inventory asset account": 13 };
const columnFor = (header: string) => { const h = header.replace("*", "").trim().toLowerCase(); const i = COLUMNS.findIndex((c) => sameHeader(c, h)); return i >= 0 ? i : ALIASES[h] ?? -1; };
type Row = { buy: boolean; sell: boolean; cells: string[] };
const blank = (): Row => ({ buy: false, sell: false, cells: COLUMNS.map(() => "") });
const SAMPLE = [COLUMNS.map((c) => c.replace("*", "")).join(","), "Consulting hour,Services,Service,CON-1,Hourly consulting,150,Services,,,,", "Brown wrapping paper,Packaging,Non-Inventory,WP-01,Everyday wrapping,5,Sales,Bulk paper,2,Purchases,"].join("\n");
function sameHeader(a: string, b: string) { return a.replace("*", "").trim().toLowerCase() === b.replace("*", "").trim().toLowerCase(); }
const empty = (r: Row) => r.cells.every((c) => !c.trim());

/**
 * QuickBooks' "Batch import products & services" (/create-items): a grid of items to type or paste in, or a CSV to load
 * into the grid first. Nothing is created until Save. Excel files (.xlsx/.xls) need converting to CSV first.
 */
export function BatchImportItemsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { productsServices, addProductOrService, updateProductOrService } = useSalesData();
  const { items: vendors } = useVendors();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 10 }, blank));
  const [overwrite, setOverwrite] = useState(false);
  const [hint, setHint] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getServiceContainer().accountService.listAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, []);
  const accountId = useMemo(() => (name: string) => accounts.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())?.id, [accounts]);

  function setCell(row: number, col: number, value: string) {
    setRows((cur) => cur.map((r, i) => (i === row ? { ...r, cells: r.cells.map((c, j) => (j === col ? value : c)) } : r)));
  }

  async function load(f: File) {
    if (!/\.(csv|tsv|txt)$/i.test(f.name)) return toast({ variant: "error", title: "Use a CSV or TSV file", description: "Save an Excel file as CSV first." });
    const text = await f.text();
    const parsed = f.name.toLowerCase().endsWith(".tsv") ? text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split("\t")) : tokenizeCsvText(text);
    if (parsed.length < 2) return toast({ variant: "error", title: "That file has no items" });
    const order = parsed[0].map(columnFor);
    if (!order.includes(0)) return toast({ variant: "error", title: "The first row needs a “Product/Service name” column" });
    const out: Row[] = [];
    for (const line of parsed.slice(1)) {
      // The sample file ends with guide rows that start with "Guide"; they are not items.
      if (/^guide\b/i.test((line[0] ?? "").trim())) break;
      const cells = COLUMNS.map(() => "");
      line.forEach((value, i) => { if (order[i] >= 0) cells[order[i]] = value.trim(); });
      if (cells.every((c) => !c)) continue;
      out.push({ buy: Boolean(cells[7] || cells[8] || cells[9] || cells[10]), sell: Boolean(cells[4] || cells[5] || cells[6]), cells });
    }
    while (out.length < 10) out.push(blank());
    setRows(out);
    toast({ variant: "success", title: `Loaded ${out.filter((r) => !empty(r)).length} items`, description: "Review them, then Save." });
  }

  function downloadSample() {
    const url = URL.createObjectURL(new Blob([SAMPLE], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "products-services-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function save() {
    const used = rows.map((r, i) => ({ r, n: i + 1 })).filter(({ r }) => !empty(r));
    const found: string[] = [];
    if (used.length === 0) found.push("Add at least one item.");
    const seen = new Set<string>();
    for (const { r, n } of used) {
      const [name, , type] = r.cells;
      if (!name.trim()) found.push(`Row ${n}: enter a product/service name.`);
      else if (seen.has(name.trim().toLowerCase())) found.push(`Row ${n}: “${name.trim()}” appears twice.`);
      seen.add(name.trim().toLowerCase());
      if (!/^(service|non-?inventory|product|inventory)$/i.test(type.trim())) found.push(`Row ${n}: item type must be Service, Non-Inventory or Inventory.`);
      if (/^inventory$/i.test(type.trim()) && r.cells[11] && !Number.isFinite(Number(r.cells[11]))) found.push(`Row ${n}: the quantity on hand must be a number.`);
      if (r.cells[12] && !Number.isFinite(Number(r.cells[12]))) found.push(`Row ${n}: the reorder point must be a number.`);
      if (r.cells[5] && !Number.isFinite(Number(r.cells[5].replace(/[$,]/g, "")))) found.push(`Row ${n}: the price must be a number.`);
      if (r.cells[8] && !Number.isFinite(Number(r.cells[8].replace(/[$,]/g, "")))) found.push(`Row ${n}: the cost must be a number.`);
      const existing = productsServices.find((p) => (p.parentId ? `${productsServices.find((q) => q.id === p.parentId)?.name ?? ""}:${p.name}` : p.name).toLowerCase() === name.trim().toLowerCase());
      if (existing && !overwrite) found.push(`Row ${n}: “${name.trim()}” already exists. Tick the overwrite box to update it.`);
    }
    setProblems(found);
    if (found.length) return;
    setSaving(true);
    let made = 0;
    let updated = 0;
    const failed: string[] = [];
    const createdParents = new Map<string, { id: string }>();
    // Parents first, so a sub-item in the same file finds its parent.
    used.sort((a, b) => (a.r.cells[0].includes(":") ? 1 : 0) - (b.r.cells[0].includes(":") ? 1 : 0));
    for (const { r } of used) {
      const [fullName, category, type, sku, salesDescription, price, income, purchaseDescription, cost, expense, vendor, quantity, reorder, asset] = r.cells.map((c) => c.trim());
      const num = (v: string) => (v ? Number(v.replace(/[$,]/g, "")) : undefined);
      // QuickBooks writes a sub-item as "Parent:Child"; the parent has to exist (or come earlier in this file).
      const colon = fullName.lastIndexOf(":");
      const parentName = colon > 0 ? fullName.slice(0, colon).trim() : "";
      const name = colon > 0 ? fullName.slice(colon + 1).trim() : fullName;
      const parent = parentName ? productsServices.find((p) => p.name.toLowerCase() === parentName.toLowerCase() && !p.parentId) ?? createdParents.get(parentName.toLowerCase()) : undefined;
      if (parentName && !parent) { failed.push(`${fullName} (parent “${parentName}” not found)`); continue; }
      const inventory = /^inventory$/i.test(type);
      const input: CreateProductInput = {
        name,
        type: /^service$/i.test(type) ? "SERVICE" : inventory ? "INVENTORY" : "PRODUCT",
        parentId: parent?.id,
        ...(inventory ? { quantityOnHand: quantity ? Number(quantity) : 0, reorderPoint: reorder ? Number(reorder) : undefined, inventoryAssetAccountId: asset ? accountId(asset) : undefined } : {}),
        category: category || undefined,
        sku: sku || undefined,
        description: salesDescription || undefined,
        salesPrice: num(price),
        incomeAccountId: income ? accountId(income) : undefined,
        purchaseDescription: purchaseDescription || undefined,
        purchaseCost: num(cost),
        expenseAccountId: expense ? accountId(expense) : undefined,
        preferredVendorId: vendor ? vendors.find((v) => v.name.toLowerCase() === vendor.toLowerCase())?.id : undefined
      };
      try {
        const existing = productsServices.find((p) => p.name.toLowerCase() === name.toLowerCase() && (p.parentId ?? "") === (parent?.id ?? ""));
        if (existing) {
          // Stock isn't overwritten by an import (use Adjust quantity), and an item can't change into an inventory item.
          const { quantityOnHand: _q, type: wanted, ...rest } = input;
          await updateProductOrService(existing.id, existing.type === "INVENTORY" || wanted !== "INVENTORY" ? { ...rest, type: wanted } : rest);
          updated += 1;
        } else { const created = await addProductOrService(input); made += 1; if (!parent) createdParents.set(name.toLowerCase(), created); }
      } catch {
        failed.push(name);
      }
    }
    setSaving(false);
    if (failed.length) return setProblems([`Could not save: ${failed.join(", ")}. The others were saved.`]);
    toast({ variant: "success", title: `${made} item${made === 1 ? "" : "s"} created${updated ? `, ${updated} updated` : ""}` });
    router.push("/items?jobId=sales-payments");
  }

  const footer = (
    <>
      <button type="button" onClick={() => leaveFormPage(router)} className="text-lg text-[#0b5d4b] hover:underline dark:text-[var(--color-link-action)]">Cancel</button>
      <Button variant="primary" disabled={saving} onClick={() => void save()}>{saving ? "Saving..." : "Save"}</Button>
    </>
  );

  return (
    <FullScreenFormShell title="Batch import products & services" onClose={() => leaveFormPage(router)} hideSettings hideTools footer={footer}>
      <div className="flex min-h-full">
        <aside className="w-[520px] shrink-0 border-r border-[var(--color-divider-tertiary)] p-6">
          <p className="mb-4 text-lg text-[var(--color-text-global)]">Import from file</p>
          <div className="rounded-lg border border-[var(--color-divider-tertiary)] p-6 text-base text-[var(--color-text-global)]">
            <p className="mb-3">Upload your file</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Import up to 2,000 items at once. For more, split them into smaller files.</li>
              <li>Accepted formats: .csv, .tsv. (Save Excel files as CSV first.)</li>
              <li>Keep your file size under 10 MB.</li>
              <li>Still not sure? <button type="button" onClick={downloadSample} className="text-[var(--color-link-action)] hover:underline">Download our sample CSV</button></li>
            </ul>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void load(f); }}
              className="mt-5 rounded border border-dashed border-[var(--color-divider-tertiary)] p-6 text-center text-[var(--color-text-primary)]"
            >
              <p>Drag and drop documents anywhere in the dotted lines</p>
              <button type="button" onClick={() => file.current?.click()} className="mt-4 flex w-full items-center gap-3 rounded border border-[var(--color-divider-tertiary)] px-3 py-3 text-[var(--color-text-global)] hover:bg-[var(--color-action-passive-subtle-hover)]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-container-background-secondary,#eef0f3)]"><Upload className="h-5 w-5" aria-hidden="true" /></span>
                Upload from this device
              </button>
              <input ref={file} type="file" accept=".csv,.tsv,.txt" aria-label="Upload a file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; }} />
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1 p-6">
          <label className="mb-6 flex items-center gap-3 text-lg text-[var(--color-text-global)]">
            <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} className="h-5 w-5 accent-[#2d6b5a]" />
            Check this box to overwrite details of existing items in your account.
          </label>
          {problems.length ? (
            <ul role="alert" className="mb-4 list-disc space-y-1 pl-5 text-base text-[var(--color-negative)]">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          ) : null}
          {hint ? (
            <div className="mb-3 flex w-fit items-start gap-4 rounded-lg bg-[#262a2e] px-4 py-3 text-white">
              <div><p className="font-semibold">Paste from a spreadsheet</p><p className="text-sm">Click a cell and paste rows copied from Excel or Sheets to fill the grid.</p></div>
              <button type="button" aria-label="Dismiss" onClick={() => setHint(false)}><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          ) : null}
          <div className="overflow-x-auto">
            <table className="min-w-[1700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-divider-tertiary)] text-[var(--color-text-global)]">
                  <th className="w-12 px-3 py-3 font-semibold">#</th>
                  <th className="w-16 border-l border-dashed border-[var(--color-divider-tertiary)] px-3 py-3 font-semibold">Buy</th>
                  <th className="w-16 border-l border-dashed border-[var(--color-divider-tertiary)] px-3 py-3 font-semibold">Sell</th>
                  {COLUMNS.map((c) => <th key={c} className="min-w-[170px] border-l border-dashed border-[var(--color-divider-tertiary)] px-3 py-3 font-semibold">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-[var(--color-divider-tertiary)]">
                    <td className="px-3 py-3 text-[var(--color-text-primary)]">{i + 1}</td>
                    <td className="border-l border-dashed border-[var(--color-divider-tertiary)] px-3"><input type="checkbox" aria-label={`Row ${i + 1} buy`} checked={r.buy} onChange={(e) => setRows((cur) => cur.map((x, k) => (k === i ? { ...x, buy: e.target.checked } : x)))} className="h-5 w-5 accent-[#2d6b5a]" /></td>
                    <td className="border-l border-dashed border-[var(--color-divider-tertiary)] px-3"><input type="checkbox" aria-label={`Row ${i + 1} sell`} checked={r.sell} onChange={(e) => setRows((cur) => cur.map((x, k) => (k === i ? { ...x, sell: e.target.checked } : x)))} className="h-5 w-5 accent-[#2d6b5a]" /></td>
                    {COLUMNS.map((c, j) => (
                      <td key={c} className="border-l border-dashed border-[var(--color-divider-tertiary)]">
                        <input
                          aria-label={`Row ${i + 1} ${c.replace("*", "")}`}
                          value={r.cells[j]}
                          onChange={(e) => setCell(i, j, e.target.value)}
                          onPaste={(e) => {
                            const text = e.clipboardData.getData("text");
                            if (!/[\t\n]/.test(text)) return;
                            e.preventDefault();
                            const block = text.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
                            setRows((cur) => {
                              const next = cur.map((x) => ({ ...x, cells: [...x.cells] }));
                              block.forEach((line, di) => {
                                while (next.length <= i + di) next.push(blank());
                                line.forEach((v, dj) => { if (j + dj < COLUMNS.length) next[i + di].cells[j + dj] = v.trim(); });
                              });
                              return next;
                            });
                          }}
                          className="h-14 w-full bg-transparent px-3 outline-none focus:bg-[var(--color-container-background-accent)]"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setRows((cur) => [...cur, blank()])} className="mt-4 inline-flex items-center gap-2 rounded border border-[#2d6b5a] px-3 py-1.5 text-base text-[#0b5d4b] hover:bg-[var(--color-action-passive-subtle-hover)] dark:text-[var(--color-link-action)]"><Plus className="h-4 w-4" aria-hidden="true" />Add row</button>
        </div>
      </div>
    </FullScreenFormShell>
  );
}

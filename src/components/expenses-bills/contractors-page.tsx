"use client";

import { PAGE_TITLE_CLASS, PageBreadcrumb } from "@/components/layout/page-header";
import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputField } from "@/components/ui/input-field";
import { Modal } from "@/components/ui/modal";
import { Table } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast/toast-context";
import { HELP_URL } from "@/configuration";
import { useCompany } from "@/lib/company/company-provider";
import { useVendors } from "@/lib/hooks/use-vendors";

function TeamArt() {
  const people = [
    { x: 40, shirt: "#1f9d9a", skin: "#c68642" },
    { x: 110, shirt: "#f2b705", skin: "#8d5524" },
    { x: 180, shirt: "#2f80c9", skin: "#e0ac69" },
    { x: 250, shirt: "#e8e8ea", skin: "#f1c27d" }
  ];
  return (
    <svg viewBox="0 0 300 150" className="h-36 w-72" aria-hidden="true">
      {people.map((p) => (
        <g key={p.x}>
          <circle cx={p.x + 20} cy="34" r="16" fill={p.skin} />
          <rect x={p.x} y="54" width="40" height="52" rx="16" fill={p.shirt} />
          <rect x={p.x + 3} y="100" width="14" height="40" rx="6" fill="#3a3f47" />
          <rect x={p.x + 23} y="100" width="14" height="40" rx="6" fill="#3a3f47" />
        </g>
      ))}
    </svg>
  );
}

// Not a separate entity -- without Payroll (out of scope, see the plan
// doc), a "contractor" here is just a vendor flagged 1099-eligible.
// Read-only; add/edit happens on the Vendors screen so there's one place
// that owns vendor data, not two.
export function ContractorsPage() {
  const { activeCompany } = useCompany();
  const { toast } = useToast();
  const { items: vendors, hydrated, add } = useVendors();
  const contractors = vendors.filter((v) => v.is1099Contractor);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState(true);
  const [saving, setSaving] = useState(false);

  function close() {
    setAdding(false);
    setName("");
    setEmail("");
    setInvite(true);
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return toast({ variant: "error", title: "Enter the contractor's name" });
    setSaving(true);
    try {
      await add({ name: name.trim(), email: email.trim() || undefined, is1099Contractor: true });
      toast({
        variant: "success",
        title: invite && email.trim() ? "Contractor added. Invite emails are not available yet." : "Contractor added"
      });
      close();
    } catch (err) {
      toast({ variant: "error", title: err instanceof Error ? err.message : "Could not add the contractor" });
    } finally {
      setSaving(false);
    }
  }

  if (!activeCompany) {
    return <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>;
  }

  return (
    <>
      {hydrated && contractors.length > 0 ? (
        <>
          <PageBreadcrumb section="Expenses &amp; Pay Bills" title="Contractors" />
          <div className="mb-[22px] flex items-center justify-between gap-3">
            <h1 className={PAGE_TITLE_CLASS}>Contractors</h1>
            <Button onClick={() => setAdding(true)}>Add a contractor</Button>
          </div>
          <Card>
            <Table.Root>
              <Table.Head>
                <Table.Row>
                  <Table.HeaderCell>Vendor</Table.HeaderCell>
                  <Table.HeaderCell>Email</Table.HeaderCell>
                  <Table.HeaderCell>Phone</Table.HeaderCell>
                  <Table.HeaderCell>Status</Table.HeaderCell>
                </Table.Row>
              </Table.Head>
              <Table.Body>
                {contractors.map((vendor) => (
                  <Table.Row key={vendor.id}>
                    <Table.Cell className="font-medium text-[var(--color-text-global)]">{vendor.name}</Table.Cell>
                    <Table.Cell className="text-[var(--color-text-primary)]">{vendor.email || "--"}</Table.Cell>
                    <Table.Cell className="text-[var(--color-text-primary)]">{vendor.phone || "--"}</Table.Cell>
                    <Table.Cell className="text-[var(--color-text-primary)]">{vendor.status === "ACTIVE" ? "Active" : "Archived"}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Card>
        </>
      ) : hydrated ? (
        <div className="flex flex-col items-center px-4 pb-16 pt-16 text-center">
          <TeamArt />
          <h1 className="mt-10 text-[32px] font-semibold leading-tight text-[var(--color-text-global)]">Add contractors to the team</h1>
          <p className="mt-6 text-xl text-[var(--color-text-primary)]">Request info, make payments, and send 1099s right from QuickBooks.</p>
          <Button className="mt-10 !px-6 !py-3 !text-lg" onClick={() => setAdding(true)}>
            Add your first contractor
          </Button>
        </div>
      ) : (
        <p className="text-sm text-[var(--color-text-primary)]">Loading…</p>
      )}

      <Modal open={adding} onClose={close} hideHeader size="sm">
        <form onSubmit={handleAdd} className="relative px-4 pb-2 pt-2">
          <button type="button" aria-label="Close" onClick={close} className="absolute -right-2 -top-2 rounded border-2 border-[var(--color-ui-primary)] p-1 text-[var(--color-text-global)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <h2 className="mb-6 text-center text-3xl text-[var(--color-text-global)]">Add a contractor</h2>
          <div className="flex flex-col gap-5">
            <InputField label="Name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <InputField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Checkbox
              checked={invite}
              onChange={(e) => setInvite(e.target.checked)}
              label="Email this contractor to complete their profile. They'll get their own account to safely share their personal details."
            />
            {HELP_URL ? (
              <a href={HELP_URL} target="_blank" rel="noopener noreferrer" className="pl-7 text-[var(--color-link-action)] hover:underline">
                How inviting a contractor works
              </a>
            ) : null}
          </div>
          <div className="mt-6 flex justify-center">
            <Button type="submit" disabled={saving}>
              Add contractor
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

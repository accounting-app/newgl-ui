"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast/toast-context";
import { getServiceContainer } from "@/lib/services/service-container-v2";
import type { Account } from "@/modules/accounting/domain/models";
import { createBankLinkToken, exchangeBankPublicToken, getBankFeedStatus, mapBankAccount, removeBankLink, syncBankFeeds, type BankFeedStatus } from "@/lib/services/bank-feeds-service";
import { openPlaidLink } from "@/lib/services/plaid-link";

const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Connect a bank, say which account in the books each of its accounts feeds, and disconnect. */
export function LinkBankDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const { toast } = useToast();
  const [status, setStatus] = useState<BankFeedStatus | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setStatus(await getBankFeedStatus());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your bank connections.");
    }
  }, []);
  useEffect(() => {
    void refresh();
    getServiceContainer().accountService.listAccounts().then((all) => setAccounts(all.filter((a) => a.category === "BANK" || a.category === "CREDIT_CARD"))).catch(() => setAccounts([]));
  }, [refresh]);

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const { linkToken } = await createBankLinkToken();
      const publicToken = await openPlaidLink(linkToken);
      if (publicToken) {
        const result = await exchangeBankPublicToken(publicToken);
        toast({ variant: "success", title: `${result.institution || "Bank"} connected`, description: "Choose which account each one feeds." });
        await refresh();
        onChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect the bank.");
    } finally {
      setBusy(false);
    }
  }

  async function map(linkedId: string, ledgerAccountId: string) {
    setError("");
    try {
      await mapBankAccount(linkedId, ledgerAccountId || null);
      await refresh();
      if (ledgerAccountId) {
        await syncBankFeeds().catch(() => undefined);
        onChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that choice.");
    }
  }

  async function disconnect(linkId: string) {
    if (!window.confirm("Disconnect this bank? Transactions already imported stay in your books.")) return;
    try {
      await removeBankLink(linkId);
      await refresh();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect.");
    }
  }

  return (
    <Modal open onClose={onClose} title="Link account" size="md">
      <div className="space-y-4">
        {status && !status.configured ? (
          <p role="status" className="text-sm text-[var(--color-text-primary)]">Bank connections aren&apos;t set up on this server yet.</p>
        ) : (
          <Button onClick={() => void connect()} disabled={busy || !status}>{busy ? "Opening..." : status?.links.length ? "Connect another bank" : "Connect a bank"}</Button>
        )}
        {(status?.links ?? []).map((link) => (
          <section key={link.id} className="rounded-lg border border-[var(--color-divider-tertiary)] p-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--color-text-global)]">{link.institution || "Bank"}</h3>
              <button type="button" onClick={() => void disconnect(link.id)} className="text-[13px] text-[var(--color-negative)] hover:underline">Disconnect</button>
            </div>
            {link.needsAttention ? <p role="alert" className="mb-2 text-xs text-[var(--color-negative)]">The last update failed. Try again, or reconnect this bank.</p> : null}
            <ul className="space-y-3">
              {link.accounts.map((a) => (
                <li key={a.id}>
                  <p className="text-sm text-[var(--color-text-global)]">{a.name}{a.mask ? ` ending ${a.mask}` : ""}{a.balance !== undefined ? ` - ${money(a.balance)}` : ""}</p>
                  <Select
                    label="Feeds this account"
                    value={a.ledgerAccountId ?? ""}
                    onChange={(value) => void map(a.id, value)}
                    options={[{ value: "", label: "Not imported" }, ...accounts.map((acc) => ({ value: acc.id, label: acc.name }))]}
                    allowCustomValue={false}
                    placeholder="Not imported"
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="text-xs text-[var(--color-icon-secondary)]">New bank activity appears under Pending in Bank transactions for you to review before it posts.</p>
        {error ? <p role="alert" className="text-sm text-[var(--color-negative)]">{error}</p> : null}
      </div>
    </Modal>
  );
}

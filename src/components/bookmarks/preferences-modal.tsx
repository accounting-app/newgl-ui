"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";

import { Modal } from "@/components/ui/modal";
import { navApps } from "@/lib/bookmarks/nav";
import { filterSummary } from "@/components/bookmarks/bookmark-form";
import { KNOWN_PAGES, pageTitle } from "@/lib/bookmarks/pages";
import { useAccountNames } from "@/lib/bookmarks/use-account-names";
import { toAppPath } from "@/lib/bookmarks/paths";
import { savePreferences, useBookmarkState } from "@/lib/bookmarks/store";

type Item = { id: string; label: string; detail?: string; checked: boolean };

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Checkbox rows that reorder by dragging, or with the arrow keys on the handle. */
function SortableChecks({ items, onChange, visible }: { items: Item[]; onChange: (items: Item[]) => void; visible?: (item: Item) => boolean }) {
  const [dragging, setDragging] = useState<string | null>(null);
  const reorder = (id: string, to: number) => onChange(move(items, items.findIndex((item) => item.id === id), to));
  return (
    <ul>
      {items.map((item, index) =>
        visible && !visible(item) ? null : (
          <li
            key={item.id}
            draggable
            onDragStart={(event) => {
              setDragging(item.id);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", item.id);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              if (dragging && dragging !== item.id) reorder(dragging, index);
            }}
            onDragEnd={() => setDragging(null)}
            className={`flex items-center gap-3 rounded px-1 py-2 ${dragging === item.id ? "bg-[var(--color-action-passive-subtle-hover)]" : ""}`}
          >
            <button
              type="button"
              aria-label={`Move ${item.label}. Use the up and down arrow keys.`}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                reorder(item.id, index + (event.key === "ArrowUp" ? -1 : 1));
              }}
              className="cursor-grab text-[var(--color-icon-secondary)]"
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>
            <label className="flex min-w-0 flex-1 items-center gap-3 text-sm text-[var(--color-text-global)]">
              <input type="checkbox" checked={item.checked} onChange={(event) => onChange(items.map((other) => (other.id === item.id ? { ...other, checked: event.target.checked } : other)))} className="h-4 w-4" />
              <span className="min-w-0">
                <span className="block truncate">{item.label}</span>
                {item.detail ? <span className="block truncate text-xs text-[var(--color-icon-secondary)]">{item.detail}</span> : null}
              </span>
            </label>
          </li>
        )
      )}
    </ul>
  );
}

export function PreferencesModal({ onClose }: { onClose: () => void }) {
  const { bookmarks, prefs, error } = useBookmarkState();
  const [tab, setTab] = useState<"navigation" | "bookmarks">("bookmarks");
  const [showLabels, setShowLabels] = useState(prefs.showLabels);
  const [apps, setApps] = useState<Item[]>(() => navApps(prefs).map((app) => ({ id: app.category.id, label: app.category.label, checked: app.visible })));
  const [pages, setPages] = useState<Item[]>(() => [
    ...bookmarks.map((bookmark) => ({ id: bookmark.path, label: bookmark.label, checked: true })),
    ...KNOWN_PAGES.filter((page) => !bookmarks.some((bookmark) => bookmark.path === page.path)).map((page) => ({ id: page.path, label: page.label, checked: false }))
  ]);
  const [search, setSearch] = useState("");
  const nameOf = useAccountNames(pages.map((page) => page.id));
  const [link, setLink] = useState({ label: "", path: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const matches = (item: Item) => `${item.label} ${item.id}`.toLowerCase().includes(search.trim().toLowerCase());
  const input = "w-full rounded border border-[var(--color-divider-secondary)] bg-[var(--color-container-background-primary)] px-3 py-2 text-sm text-[var(--color-text-global)]";

  function addLink() {
    const path = toAppPath(link.path, window.location.origin);
    if (!path) return setProblem("Enter a page of this app, such as /reports/profit-loss.");
    const label = link.label.trim() || pageTitle(path);
    setPages([{ id: path, label, checked: true }, ...pages.filter((page) => page.id !== path)]);
    setLink({ label: "", path: "" });
    setProblem(null);
  }

  async function save() {
    setSaving(true);
    setProblem(null);
    try {
      await savePreferences(
        pages.filter((page) => page.checked).map((page) => ({ label: page.label, path: page.id })),
        { showLabels, apps: apps.map((app) => ({ id: app.id, visible: app.checked })) }
      );
      onClose();
    } catch (failure) {
      setProblem(failure instanceof Error ? failure.message : "That didn't save. Try again.");
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Customize preferences" size="lg" onTop>
      <div className="flex gap-6">
        <div role="tablist" aria-orientation="vertical" className="flex w-32 shrink-0 flex-col gap-1">
          {(["navigation", "bookmarks"] as const).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded px-3 py-2 text-left text-sm capitalize text-[var(--color-text-global)] ${tab === key ? "bg-[var(--color-action-passive-subtle-hover)] font-semibold" : ""}`}>
              {key}
            </button>
          ))}
        </div>
        <div className="h-[55vh] min-w-0 flex-1 overflow-y-auto pr-1">
          {tab === "navigation" ? (
            <>
              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-sm font-semibold text-[var(--color-text-global)]">Left navigation labels</span>
                  <span className="block text-sm text-[var(--color-text-primary)]">Turning off labels in your left navigation makes room to see more of your apps.</span>
                </span>
                <input type="checkbox" role="switch" checked={showLabels} onChange={(event) => setShowLabels(event.target.checked)} className="mt-1 h-5 w-5" />
              </label>
              <p className="mt-6 text-sm font-semibold text-[var(--color-text-global)]">Left navigation apps</p>
              <p className="mb-2 text-sm text-[var(--color-text-primary)]">Choose which apps to show or hide in your left navigation. You can still see hidden apps in your more apps menu.</p>
              <SortableChecks items={apps} onChange={setApps} />
            </>
          ) : (
            <>
              <input aria-label="Search pages to bookmark" placeholder="Search pages to bookmark" value={search} onChange={(event) => setSearch(event.target.value)} className={input} />
              <p className="mt-4 text-sm font-semibold text-[var(--color-text-global)]">Add any page or filtered view</p>
              <p className="text-xs text-[var(--color-text-primary)]">Paste an address from your browser&apos;s address bar.</p>
              <div className="mt-2 flex gap-2">
                <input aria-label="Name of the link" placeholder="Name" maxLength={80} value={link.label} onChange={(event) => setLink({ ...link, label: event.target.value })} className={`${input} max-w-40`} />
                <input aria-label="Page address" placeholder="/reports/profit-loss?accountingMethod=cash" value={link.path} onChange={(event) => setLink({ ...link, path: event.target.value })} className={input} />
                <button type="button" onClick={addLink} className="rounded border border-[var(--color-divider-secondary)] px-3 text-sm font-semibold text-[var(--color-text-global)]">Add</button>
              </div>
              <p className="mb-1 mt-4 text-sm text-[var(--color-text-primary)]">Select pages to bookmark, and drag and reorder them to fit the way you work:</p>
              <SortableChecks items={pages.map((page) => ({ ...page, detail: page.id.includes("?") ? [pageTitle(page.id), filterSummary(page.id, nameOf)].filter(Boolean).join(" · ") : undefined }))} onChange={setPages} visible={matches} />
            </>
          )}
        </div>
      </div>
      {problem || error ? <p role="alert" className="mt-3 text-sm text-[var(--color-text-negative,#d52b1e)]">{problem ?? error}</p> : null}
      <div className="mt-4 flex justify-end">
        <button type="button" disabled={saving || Boolean(error)} onClick={() => void save()} className="rounded bg-[var(--color-action-standard)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          Save and close
        </button>
      </div>
    </Modal>
  );
}

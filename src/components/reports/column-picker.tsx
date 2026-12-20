"use client";

import { useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

type Entry = { key: string; on: boolean };
const TOTAL = 460;
const MIN = 90;

/**
 * QuickBooks' Columns box: the columns on the report (drag to reorder) above a movable separator,
 * and the ones that can still be added below it. Ticking a column below adds it to the end of the list above; unticking one above moves it back.
 */
export function ColumnPicker({ columns, label, onChange }: { columns: Entry[]; label: (key: string) => string; onChange: (next: Entry[]) => void }) {
  const [top, setTop] = useState(250);
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const start = useRef<{ y: number; top: number } | null>(null);
  const on = columns.filter((c) => c.on);
  const off = columns.filter((c) => !c.on).sort((a, b) => label(a.key).localeCompare(label(b.key)));

  function reorder(to: number) {
    if (dragging !== null && dragging !== to) {
      const next = [...on];
      const [moved] = next.splice(dragging, 1);
      next.splice(to, 0, moved);
      onChange([...next, ...columns.filter((c) => !c.on)]);
    }
    setDragging(null);
    setOver(null);
  }
  const turnOff = (key: string) => onChange([...on.filter((c) => c.key !== key), ...columns.filter((c) => !c.on), { key, on: false }]);
  const turnOn = (key: string) => onChange([...on, { key, on: true }, ...columns.filter((c) => !c.on && c.key !== key)]);

  const scroll = "overflow-y-auto pr-2 [scrollbar-color:var(--color-divider-tertiary)_transparent] [scrollbar-width:thin]";
  return (
    <div className="flex flex-col" style={{ height: TOTAL }}>
      <div className={scroll} style={{ height: top }}>
        <p className="py-2 text-base text-[var(--color-text-global)]">Drag columns to reorder.</p>
        <ul>
          {on.map((column, index) => (
            <li
              key={column.key}
              draggable
              onDragStart={() => setDragging(index)}
              onDragOver={(e) => { e.preventDefault(); setOver(index); }}
              onDrop={() => reorder(index)}
              onDragEnd={() => { setDragging(null); setOver(null); }}
              className={`flex items-center gap-3 rounded px-2 py-2.5 hover:bg-[var(--color-container-background-secondary)] ${over === index && dragging !== null && dragging !== index ? "outline outline-2 outline-[var(--color-qbo-green)]" : ""}`}
            >
              <Checkbox label={label(column.key)} checked onChange={() => turnOff(column.key)} />
              <span title="Reorder" className="ml-auto cursor-grab text-[var(--color-icon-secondary)]"><GripVertical className="h-5 w-5" aria-hidden="true" /></span>
            </li>
          ))}
        </ul>
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize the column lists"
        title="Drag to resize"
        onPointerDown={(e) => { start.current = { y: e.clientY, top }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current) setTop(Math.max(MIN, Math.min(TOTAL - MIN - 14, start.current.top + e.clientY - start.current.y))); }}
        onPointerUp={() => { start.current = null; }}
        className="my-1 flex h-3.5 shrink-0 cursor-row-resize items-center justify-center rounded-full bg-[var(--color-container-background-secondary)]"
      >
        <span className="flex gap-1" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-[var(--color-icon-secondary)]" />)}</span>
      </div>
      <div className={`${scroll} flex-1`}>
        <p className="py-2 text-base text-[var(--color-text-global)]">Select columns to add to the report.</p>
        <ul>
          {off.map((column) => (
            <li key={column.key} className="px-2 py-2.5"><Checkbox label={label(column.key)} checked={false} onChange={() => turnOn(column.key)} /></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

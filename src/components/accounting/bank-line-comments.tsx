"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";

export type LineComment = { id: string; text: string; at: string; kind: "comment" | "message" };

/**
 * Notes on bank lines. A comment is on one line; a message is written once for the selected lines and saved
 * as a note on each. Nothing is emailed: sending a message to an accountant needs the email service.
 */
export function BankLineCommentsModal({
  open,
  title,
  existing,
  kind,
  onSave,
  onClose
}: {
  open: boolean;
  title: string;
  existing: LineComment[];
  kind: LineComment["kind"];
  onSave: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      {existing.length > 0 ? (
        <ul className="mb-4 max-h-48 space-y-2 overflow-y-auto text-sm">
          {existing.map((c) => (
            <li key={c.id} className="rounded border border-[var(--color-divider-tertiary)] p-2">
              <p className="whitespace-pre-wrap">{c.text}</p>
              <p className="mt-1 text-xs text-[var(--color-icon-secondary)]">{c.kind === "message" ? "Message" : "Comment"} · {new Date(c.at).toLocaleString()}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <Textarea label={kind === "message" ? "Message" : "Add a comment"} value={text} onChange={(event) => setText(event.target.value)} rows={4} />
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" className="!rounded-md" onClick={onClose}>Cancel</Button>
        <Button className="!rounded-md" disabled={!text.trim()} onClick={() => { onSave(text.trim()); setText(""); }}>Save</Button>
      </div>
    </Modal>
  );
}

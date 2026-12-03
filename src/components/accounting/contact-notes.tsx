"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, Italic, List, ListOrdered, MessageSquare, MoreHorizontal, RefreshCw, Star, Underline } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { noteHasText, plainTextToHtml, sanitizeNoteHtml } from "@/lib/contacts/note-html";
import type { ContactNote } from "@/lib/contacts/contact-extras";

const ICON_BUTTON = "rounded p-1 text-[var(--color-icon-secondary)] hover:bg-[var(--color-action-passive-subtle-hover)]";

/** "12/03/2026 | 01:07 AM", as QuickBooks shows it. */
export function formatNoteStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return `${date} | ${time}`;
}

function noteBodyHtml(note: ContactNote): string {
  if (note.body !== undefined) return sanitizeNoteHtml(note.body);
  return plainTextToHtml(note.text ?? "");
}

const FORMATS = [
  { command: "bold", label: "Bold", icon: Bold },
  { command: "italic", label: "Italic", icon: Italic },
  { command: "underline", label: "Underline", icon: Underline },
  { command: "insertOrderedList", label: "Numbered list", icon: ListOrdered },
  { command: "insertUnorderedList", label: "Bulleted list", icon: List }
] as const;

function NoteForm({ initialTitle = "", initialBody = "", onSubmit, onCancel }: {
  initialTitle?: string;
  initialBody?: string;
  onSubmit: (title: string, body: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [hasText, setHasText] = useState(noteHasText(initialBody));
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editor.current) editor.current.innerHTML = initialBody;
    // Only the first render fills the box; after that the user's typing owns it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function post() {
    const body = sanitizeNoteHtml(editor.current?.innerHTML ?? "");
    if (!noteHasText(body)) return;
    onSubmit(title.trim(), body);
  }

  return (
    <div className="mt-4 rounded border border-[var(--color-divider-tertiary)] p-3">
      <input
        aria-label="Note title"
        placeholder="Add title..."
        value={title}
        maxLength={120}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full border-b border-[var(--color-divider-tertiary)] bg-transparent pb-2 text-base text-[var(--color-text-global)] outline-none"
      />
      <div className="mt-2 flex items-center gap-1">
        {FORMATS.map(({ command, label, icon: Icon }) => (
          <button
            key={command}
            type="button"
            aria-label={label}
            title={label}
            // mouseDown would take focus (and the selection) away from the editor.
            onMouseDown={(e) => {
              e.preventDefault();
              editor.current?.focus();
              document.execCommand(command);
              setHasText(noteHasText(editor.current?.innerHTML ?? ""));
            }}
            className={ICON_BUTTON}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div
        ref={editor}
        role="textbox"
        aria-label="Note"
        aria-multiline="true"
        contentEditable
        suppressContentEditableWarning
        data-placeholder="Add note..."
        onInput={() => setHasText(noteHasText(editor.current?.innerHTML ?? ""))}
        onPaste={(e) => {
          // Paste as plain text so outside styling never gets in.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        className="mt-2 min-h-[96px] text-base text-[var(--color-text-global)] outline-none empty:before:text-[var(--color-text-secondary,#6b6c72)] empty:before:content-[attr(data-placeholder)] [&_ol]:ml-6 [&_ol]:list-decimal [&_ul]:ml-6 [&_ul]:list-disc"
      />
      <div className="mt-2 flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" onClick={post} disabled={!hasText}>Post</Button>
      </div>
    </div>
  );
}

function NoteCard({ note, author, onChange, onDelete }: {
  note: ContactNote;
  author: string;
  onChange: (note: ContactNote) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comment, setComment] = useState("");
  const comments = note.comments ?? [];

  if (editing) {
    return (
      <li className="border-b border-[var(--color-divider-tertiary)] pb-4">
        <NoteForm
          initialTitle={note.title ?? ""}
          initialBody={noteBodyHtml(note)}
          onCancel={() => setEditing(false)}
          onSubmit={(title, body) => {
            onChange({ ...note, title: title || undefined, body, text: undefined, updatedAt: new Date().toISOString() });
            setEditing(false);
          }}
        />
      </li>
    );
  }

  function addComment() {
    const text = comment.trim();
    if (text === "") return;
    onChange({ ...note, comments: [...comments, { id: crypto.randomUUID(), author, text, createdAt: new Date().toISOString() }] });
    setComment("");
  }

  return (
    <li className="border-b border-[var(--color-divider-tertiary)] py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {note.title ? <p className="font-bold text-[var(--color-text-global)]">{note.title}</p> : null}
          <p className="text-sm">{note.author ?? "You"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-2 text-sm">{formatNoteStamp(note.createdAt)}</span>
          <button
            type="button"
            aria-label={note.starred ? "Remove star" : "Star note"}
            aria-pressed={!!note.starred}
            onClick={() => onChange({ ...note, starred: !note.starred })}
            className={ICON_BUTTON}
          >
            <Star className={`h-5 w-5 ${note.starred ? "fill-current text-[var(--color-qbo-green-text)]" : ""}`} aria-hidden="true" />
          </button>
          <DropdownMenu
            trigger={(props) => (
              <button type="button" aria-label="Note actions" {...props} className={ICON_BUTTON}>
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            items={[
              { label: "Edit", onSelect: () => setEditing(true) },
              {
                label: "Delete",
                onSelect: () => {
                  void requestConfirmation({
                    title: "Delete this note?",
                    message: "This can't be undone.",
                    confirmLabel: "Delete",
                    warning: true
                  }).then((ok) => {
                    if (ok) onDelete();
                  });
                }
              }
            ]}
          />
        </div>
      </div>
      <div
        className="mt-2 text-base text-[var(--color-text-global)] [&_ol]:ml-6 [&_ol]:list-decimal [&_ul]:ml-6 [&_ul]:list-disc"
        // Cleaned by sanitizeNoteHtml: only formatting tags, no attributes.
        dangerouslySetInnerHTML={{ __html: noteBodyHtml(note) }}
      />
      {note.updatedAt ? <p className="mt-1 text-xs">Edited {formatNoteStamp(note.updatedAt)}</p> : null}

      <button
        type="button"
        aria-label={commentsOpen ? "Hide comments" : "Show comments"}
        onClick={() => setCommentsOpen((v) => !v)}
        className="mt-3 flex items-center gap-1 text-sm text-[var(--color-icon-secondary)] hover:underline"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        {comments.length}
      </button>
      {commentsOpen || comments.length > 0 ? (
        <div className="mt-2">
          {comments.map((c) => (
            <div key={c.id} className="mb-2 border-l-2 border-[var(--color-divider-tertiary)] pl-3">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span>{c.author}</span>
                <span>{formatNoteStamp(c.createdAt)}</span>
              </div>
              <p className="whitespace-pre-line text-base text-[var(--color-text-global)]">{c.text}</p>
            </div>
          ))}
          <input
            aria-label="Add comment"
            placeholder="Add comment..."
            value={comment}
            maxLength={500}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addComment();
              }
            }}
            className="w-full border-b border-[var(--color-divider-tertiary)] bg-transparent py-1 text-base text-[var(--color-text-global)] outline-none"
          />
        </div>
      ) : null}
    </li>
  );
}

/** QuickBooks-style Notes tab: add / edit / delete, star, comments. The list lives with the caller. */
export function ContactNotes({ notes, author, onChange, onReload }: {
  notes: ContactNote[];
  author: string;
  onChange: (notes: ContactNote[]) => void;
  onReload: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const shown = onlyStarred ? notes.filter((n) => n.starred) : notes;

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between border-b border-[var(--color-divider-tertiary)] pb-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Show starred notes only"
            aria-pressed={onlyStarred}
            title="Starred notes"
            onClick={() => setOnlyStarred((v) => !v)}
            className={ICON_BUTTON}
          >
            <Star className={`h-5 w-5 ${onlyStarred ? "fill-current text-[var(--color-qbo-green-text)]" : ""}`} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Reload notes" title="Reload notes" onClick={onReload} className={ICON_BUTTON}>
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={() => setAdding(true)} className="text-base text-[var(--color-qbo-green-text)] hover:underline">+ Add note</button>
      </div>
      {adding ? (
        <NoteForm
          onCancel={() => setAdding(false)}
          onSubmit={(title, body) => {
            const note: ContactNote = { id: crypto.randomUUID(), title: title || undefined, body, author, createdAt: new Date().toISOString() };
            onChange([note, ...notes]);
            setAdding(false);
          }}
        />
      ) : null}
      {shown.length === 0 && !adding ? (
        <p className="py-20 text-center text-base">{onlyStarred ? "No starred notes" : "No notes yet"}</p>
      ) : (
        <ul className="mt-2">
          {shown.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              author={author}
              onChange={(next) => onChange(notes.map((x) => (x.id === n.id ? next : x)))}
              onDelete={() => onChange(notes.filter((x) => x.id !== n.id))}
            />
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs">Notes are saved in this browser only.</p>
    </div>
  );
}

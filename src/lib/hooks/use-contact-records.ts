"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast/toast-context";
import { loadExtras, saveExtras, type ContactNote, type ContactTask } from "@/lib/contacts/contact-extras";
import {
  createContactNote, createContactTask, createCustomField, deleteContactNote, deleteContactTask, deleteCustomField, listContactNotes, listContactTasks,
  listCustomFields, renameCustomField, updateContactNote, updateContactTask, type ContactPath, type CustomField, type CustomFieldKind
} from "@/lib/services/contact-records-service";

const sameComments = (a?: ContactNote["comments"], b?: ContactNote["comments"]) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

/**
 * A contact's notes from the server. `save` takes the whole new list (what the notes screen works with) and sends
 * only what differs: new notes are created, changed ones updated, missing ones deleted. Notes kept in this browser
 * before the server had a place for them are uploaded once, when the server has none.
 */
export function useContactNotes(kind: ContactPath, contactId: string) {
  const { toast } = useToast();
  const [notes, setNotes] = useState<ContactNote[]>([]);
  const current = useRef<ContactNote[]>([]);
  const migrated = useRef(new Set<string>());

  const reload = useCallback(async () => {
    if (!contactId) return;
    try {
      let list = await listContactNotes(kind, contactId);
      const local = loadExtras(contactId);
      if (list.length === 0 && local.noteList?.length && !migrated.current.has(contactId)) {
        migrated.current.add(contactId);
        for (const note of [...local.noteList].reverse()) {
          await createContactNote(kind, contactId, { title: note.title, body: note.body ?? (note.text ? `<p>${note.text}</p>` : ""), author: note.author, starred: note.starred, comments: note.comments });
        }
        saveExtras(contactId, { ...local, noteList: undefined });
        list = await listContactNotes(kind, contactId);
      }
      current.current = list;
      setNotes(list);
    } catch (err) {
      toast({ variant: "error", title: "Could not load notes", description: err instanceof Error ? err.message : undefined });
    }
  }, [kind, contactId, toast]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (next: ContactNote[]) => {
      const before = new Map(current.current.map((n) => [n.id, n]));
      const nextIds = new Set(next.map((n) => n.id));
      current.current = next;
      setNotes(next);
      try {
        for (const note of next) {
          const old = before.get(note.id);
          if (!old) await createContactNote(kind, contactId, { title: note.title, body: note.body ?? "", author: note.author, starred: note.starred, comments: note.comments });
          else if (old.title !== note.title || old.body !== note.body || !!old.starred !== !!note.starred || !sameComments(old.comments, note.comments)) {
            await updateContactNote(note.id, { title: note.title ?? null, body: note.body ?? "", starred: !!note.starred, comments: note.comments ?? [] });
          }
        }
        for (const id of before.keys()) if (!nextIds.has(id)) await deleteContactNote(id);
      } catch (err) {
        toast({ variant: "error", title: "Could not save the note", description: err instanceof Error ? err.message : undefined });
      }
      // The server's copy replaces the local one, so new notes get their real ids and times.
      await reload();
    },
    [kind, contactId, reload, toast]
  );

  return { notes, save, reload };
}

/** A contact's tasks from the server, with the browser-only ones uploaded once. */
export function useContactTasks(kind: ContactPath, contactId: string) {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<ContactTask[]>([]);
  const migrated = useRef(new Set<string>());

  const reload = useCallback(async () => {
    if (!contactId) return;
    try {
      let list = await listContactTasks(kind, contactId);
      const local = loadExtras(contactId);
      if (list.length === 0 && local.taskList?.length && !migrated.current.has(contactId)) {
        migrated.current.add(contactId);
        for (const task of local.taskList) await createContactTask(kind, contactId, { title: task.title, priority: task.priority, assignedTo: task.assignedTo, dueDate: task.dueDate || null });
        saveExtras(contactId, { ...local, taskList: undefined });
        list = await listContactTasks(kind, contactId);
      }
      setTasks(list);
    } catch (err) {
      toast({ variant: "error", title: "Could not load tasks", description: err instanceof Error ? err.message : undefined });
    }
  }, [kind, contactId, toast]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const add = useCallback(
    async (task: Pick<ContactTask, "title" | "priority" | "assignedTo" | "dueDate">) => {
      try {
        await createContactTask(kind, contactId, { ...task, dueDate: task.dueDate || null });
      } catch (err) {
        toast({ variant: "error", title: "Could not save the task", description: err instanceof Error ? err.message : undefined });
      }
      await reload();
    },
    [kind, contactId, reload, toast]
  );
  const complete = useCallback(
    async (taskId: string) => {
      setTasks((list) => list.filter((t) => t.id !== taskId));
      try {
        await deleteContactTask(taskId);
      } catch (err) {
        toast({ variant: "error", title: "Could not remove the task", description: err instanceof Error ? err.message : undefined });
        await reload();
      }
    },
    [reload, toast]
  );
  const edit = useCallback(
    async (taskId: string, patch: Parameters<typeof updateContactTask>[1]) => {
      try {
        await updateContactTask(taskId, patch);
      } catch (err) {
        toast({ variant: "error", title: "Could not save the task", description: err instanceof Error ? err.message : undefined });
      }
      await reload();
    },
    [reload, toast]
  );

  return { tasks, add, complete, edit, reload };
}

/** The company's custom fields for customers or vendors. */
export function useCustomFields(kind: CustomFieldKind) {
  const { toast } = useToast();
  const [fields, setFields] = useState<CustomField[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const reload = useCallback(async () => {
    try {
      setFields(await listCustomFields(kind));
    } catch {
      setFields([]);
    } finally {
      setHydrated(true);
    }
  }, [kind]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (action: () => Promise<unknown>, failure: string) => {
      try {
        await action();
        await reload();
        return true;
      } catch (err) {
        toast({ variant: "error", title: failure, description: err instanceof Error ? err.message : undefined });
        return false;
      }
    },
    [reload, toast]
  );
  return {
    fields,
    hydrated,
    reload,
    add: (name: string) => run(() => createCustomField(kind, name), "Could not add the custom field"),
    rename: (id: string, name: string) => run(() => renameCustomField(id, name), "Could not rename the custom field"),
    remove: (id: string) => run(() => deleteCustomField(id), "Could not remove the custom field")
  };
}

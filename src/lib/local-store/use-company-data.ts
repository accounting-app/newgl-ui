"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_API_URL } from "@/configuration";
import { request } from "@/lib/services/http-service-container";

/**
 * A per-company value kept on the server (newgl-api's company-data.ts), with the same shape as usePersistedJSON
 * and the same key: the server stores it under the key's last part, for the active company. The browser keeps a
 * copy, which is what shows when the server can't be reached, and what is uploaded the first time the server has
 * nothing (values saved before this moved off the browser).
 */
export function useCompanyData<T>(storageKey: string, initialValue: T) {
  const [value, setState] = useState<T>(initialValue);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const current = useRef(value);
  const hydrated = hydratedKey === storageKey;
  const pending = storageKey.includes(":pending:");
  const path = `/company-data/${storageKey.split(":").pop()}`;

  useEffect(() => {
    let cancelled = false;
    const show = (next: T) => {
      if (cancelled) return;
      current.current = next;
      setState(next);
      setHydratedKey(storageKey);
    };
    const local = readLocal<T>(storageKey);
    if (pending) return show(local ?? initialValue);
    void request<{ value: T | null }>(BASE_API_URL, path)
      .then((stored) => {
        if (stored.value !== null) {
          writeLocal(storageKey, stored.value);
          return show(stored.value);
        }
        if (local !== undefined) save(path, local);
        show(local ?? initialValue);
      })
      .catch(() => show(local ?? initialValue));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const setValue = useCallback(
    (next: T | ((current: T) => T)) => {
      const resolved = typeof next === "function" ? (next as (current: T) => T)(current.current) : next;
      current.current = resolved;
      setState(resolved);
      writeLocal(storageKey, resolved);
      if (!pending) save(path, resolved);
    },
    [storageKey, path, pending]
  );

  return [value, setValue, hydrated] as const;
}

/** The same, for a list of records with ids: the shape useLocalCollection has. */
export function useCompanyCollection<T extends { id: string }>(storageKey: string) {
  const [items, setItems, hydrated] = useCompanyData<T[]>(storageKey, []);
  const add = useCallback((item: T) => setItems((current) => [...current, item]), [setItems]);
  const update = useCallback((id: string, patch: Partial<T>) => setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item))), [setItems]);
  const remove = useCallback((id: string) => setItems((current) => current.filter((item) => item.id !== id)), [setItems]);
  return { items, hydrated, add, update, remove };
}

// Saves go out one after another, so an older value never lands after a newer one. Changes made while one is on
// its way (a batch of bank lines) are sent once, with the latest value.
const waiting = new Map<string, unknown>();
let queue: Promise<unknown> = Promise.resolve();
function save(path: string, value: unknown) {
  const queued = waiting.has(path);
  waiting.set(path, value);
  if (queued) return;
  queue = queue
    .then(() => {
      const latest = waiting.get(path);
      waiting.delete(path);
      return request(BASE_API_URL, path, { method: "PUT", body: JSON.stringify({ value: latest }) });
    })
    .catch((err) => console.warn("Could not save to the server", err));
}

function readLocal<T>(key: string): T | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The server copy is the one that counts.
  }
}

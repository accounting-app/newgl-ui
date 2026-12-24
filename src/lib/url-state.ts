"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

// Keeps a screen's filters in the address (?tab=POSTED&q=rent), so a reload, a copied link or a bookmark
// brings the screen back the way it was. Read once after mounting (the server renders the defaults),
// written whenever the value changes through the setter.

type Codec<T> = { parse: (raw: string) => T | null; format: (value: T) => string };

/** Every filter currently on screen, so "Add current page" also captures values the address has lost. */
const onScreen = new Map<symbol, () => { name: string; value: string | null }>();

export function withParams(path: string, params: Iterable<{ name: string; value: string | null }>): string {
  const [base, query = ""] = path.split("?");
  const next = new URLSearchParams(query);
  for (const { name, value } of params) {
    if (value === null) next.delete(name);
    else next.set(name, value);
  }
  return next.size ? `${base}?${next}` : base;
}

/** The address of what is on screen now. */
export function currentAppPath(): string {
  return withParams(`${window.location.pathname}${window.location.search}`, [...onScreen.values()].map((read) => read()));
}

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useCodecUrlState<T>(name: string, fallback: T, codec: Codec<T>): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(fallback);
  const latest = useRef(value);
  const settings = useRef({ fallback, codec });
  const toParam = useCallback((next: T) => {
    const text = settings.current.codec.format(next);
    return text === settings.current.codec.format(settings.current.fallback) ? null : text;
  }, []);

  useBrowserLayoutEffect(() => {
    const raw = new URLSearchParams(window.location.search).get(name);
    const parsed = raw === null ? null : settings.current.codec.parse(raw);
    if (parsed !== null) {
      latest.current = parsed;
      setValue(parsed);
    }
    const key = Symbol(name);
    onScreen.set(key, () => ({ name, value: toParam(latest.current) }));
    return () => {
      onScreen.delete(key);
    };
  }, [name, toParam]);

  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (action) => {
      const next = typeof action === "function" ? (action as (current: T) => T)(latest.current) : action;
      latest.current = next;
      setValue(next);
      const path = withParams(`${window.location.pathname}${window.location.search}`, [{ name, value: toParam(next) }]);
      // null, not history.state: Next.js then tells useSearchParams about the new address.
      window.history.replaceState(null, "", path);
    },
    [name, toParam]
  );

  return [value, set];
}

/** A text filter. `allowed` guards against made-up values typed into the address. */
export function useUrlState<T extends string = string>(name: string, fallback: NoInfer<T>, allowed?: readonly T[]) {
  return useCodecUrlState<T>(name, fallback, {
    parse: (raw) => (!allowed || allowed.includes(raw as T) ? (raw as T) : null),
    format: (value) => value
  });
}

/** A group of text filters kept in one parameter; unknown keys and non-text values are ignored. */
export function useUrlObjectState<T extends Record<string, unknown>>(name: string, fallback: T) {
  return useCodecUrlState<T>(name, fallback, {
    parse: (raw) => {
      try {
        const data = JSON.parse(raw) as Record<string, unknown>;
        const known = Object.entries(data).filter(([key, value]) => key in fallback && typeof value === "string");
        return { ...fallback, ...Object.fromEntries(known) } as T;
      } catch {
        return null;
      }
    },
    format: (value) => JSON.stringify(Object.fromEntries(Object.entries(value).filter(([key, v]) => v !== fallback[key])))
  });
}

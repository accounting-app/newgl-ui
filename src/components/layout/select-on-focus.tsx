"use client";

import { useEffect } from "react";

/** Selects the whole value of a number field when it is clicked into, so typing replaces it (as in QuickBooks) instead of adding to it. */
export function SelectOnFocus() {
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number" && !target.readOnly) target.select();
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  return null;
}

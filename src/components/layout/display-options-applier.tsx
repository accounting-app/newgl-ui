"use client";

import { useEffect } from "react";
import { OPTIONS_EVENT, applyOptions, loadOptions } from "@/lib/display-options";

/** Applies the saved display options (font size, colours) on every page. */
export function DisplayOptionsApplier() {
  useEffect(() => {
    const run = () => applyOptions(loadOptions());
    run();
    window.addEventListener(OPTIONS_EVENT, run);
    return () => window.removeEventListener(OPTIONS_EVENT, run);
  }, []);
  return null;
}

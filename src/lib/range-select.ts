import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";

// RIGHTTOOL #81 Shift-Click In All Lists
/**
 * RightTool "Shift-click in all lists": tick one row, then hold Shift and tick another, and every row in between
 * follows. `wanted` is what the clicked row is being set to; the rows in the range get the same value.
 */
export function rangeToggle(orderedIds: readonly string[], current: ReadonlySet<string>, lastId: string | null, clickedId: string, shift: boolean, wanted: boolean): Set<string> {
  const next = new Set(current);
  const a = shift && lastId ? orderedIds.indexOf(lastId) : -1;
  const b = orderedIds.indexOf(clickedId);
  const range = a >= 0 && b >= 0 ? orderedIds.slice(Math.min(a, b), Math.max(a, b) + 1) : [clickedId];
  for (const id of range) {
    if (wanted) next.add(id);
    else next.delete(id);
  }
  return next;
}

/** Stops the browser from selecting text when Shift is held on a checkbox. */
export const keepShiftClick = (event: { shiftKey: boolean; preventDefault: () => void }) => {
  if (event.shiftKey) event.preventDefault();
};

/**
 * Returns `tick(id, wanted, event)` for a checkbox's onChange. Pass the ids in the order the rows are shown,
 * or a function returning them (handy when the list is worked out lower down in the component).
 * Example: `onChange={(e) => tick(row.id, e.target.checked, e)}`.
 */
export function useRangeSelect(ordered: readonly string[] | (() => readonly string[]), setSelected: Dispatch<SetStateAction<Set<string>>>) {
  const last = useRef<string | null>(null);
  return useCallback(
    (id: string, wanted: boolean, event?: { nativeEvent?: Event }) => {
      const shift = Boolean((event?.nativeEvent as MouseEvent | undefined)?.shiftKey);
      const from = last.current;
      const ids = typeof ordered === "function" ? ordered() : ordered;
      setSelected((current) => rangeToggle(ids, current, from, id, shift, wanted));
      last.current = id;
    },
    [ordered, setSelected]
  );
}

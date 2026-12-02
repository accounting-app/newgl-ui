// The button look from Chart of accounts, which is the app's reference screen:
// 37px tall, small rounded corners, green outline buttons and a green split
// "New ..." button. Screens import these instead of re-typing the classes.
export const QBO_OUTLINE_BUTTON =
  "inline-flex h-[37px] items-center gap-2 rounded-md border border-[var(--color-qbo-green-border)] bg-[var(--color-container-background-primary)] px-4 text-base font-medium text-[var(--color-qbo-green-text)] hover:bg-[var(--color-action-passive-subtle-hover)]";

export const QBO_SPLIT_MAIN_BUTTON =
  "h-[37px] rounded-l-md bg-[var(--color-qbo-green)] px-4 text-base font-medium text-white hover:bg-[var(--color-qbo-green-hover)]";

export const QBO_SPLIT_TOGGLE_BUTTON =
  "flex h-[37px] w-[38px] items-center justify-center rounded-r-md border-l border-white/40 bg-[var(--color-qbo-green)] text-white hover:bg-[var(--color-qbo-green-hover)]";

// Outline version of the split button (Print Checks).
export const QBO_OUTLINE_SPLIT_MAIN_BUTTON =
  "inline-flex h-[37px] items-center rounded-l-md border border-[var(--color-qbo-green-border)] bg-[var(--color-container-background-primary)] px-4 text-base font-medium text-[var(--color-qbo-green-text)] hover:bg-[var(--color-action-passive-subtle-hover)]";

export const QBO_OUTLINE_SPLIT_TOGGLE_BUTTON =
  "flex h-[37px] w-[38px] items-center justify-center rounded-r-md border border-l-0 border-[var(--color-qbo-green-border)] bg-[var(--color-container-background-primary)] text-[var(--color-qbo-green-text)] hover:bg-[var(--color-action-passive-subtle-hover)]";

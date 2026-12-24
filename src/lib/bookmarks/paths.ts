// What may be saved as a bookmark: an address inside this app. The API applies the same rule.

export function isAppPath(value: string): boolean {
  return /^\/(?!\/)[^\\\u0000-\u001f\u007f]*$/.test(value) && value.length <= 2000;
}

/** Accepts a path, or a full link to this app (pasted from the address bar). Anything else gives null. */
export function toAppPath(input: string, origin: string): string | null {
  const text = input.trim();
  if (origin && (text === origin || text.startsWith(`${origin}/`))) return toAppPath(text.slice(origin.length) || "/", "");
  return isAppPath(text) ? text : null;
}

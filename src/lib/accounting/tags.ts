/** Tags live on a transaction as one comma-separated detail, so no schema change is needed. */
export function parseTags(value: string | undefined): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of (value ?? "").split(",")) {
    const tag = part.trim();
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      tags.push(tag);
    }
  }
  return tags;
}

export const joinTags = (tags: string[]) => tags.join(", ");

/** "Copy Tags To Memo": adds the tags to the end of the memo, once. */
export function tagsToMemo(memo: string, tags: string[]): string {
  if (tags.length === 0) return memo;
  const line = `Tags: ${joinTags(tags)}`;
  if (memo.includes(line)) return memo;
  return memo.trim() ? `${memo.trimEnd()}\n${line}` : line;
}

/** The transaction's details with its tags set (or removed when there are none). */
export function withTags(details: Record<string, string> | undefined, tags: string): Record<string, string> | undefined {
  const { tags: _old, ...rest } = details ?? {};
  const clean = joinTags(parseTags(tags));
  const next = clean ? { ...rest, tags: clean } : rest;
  return Object.keys(next).length > 0 ? next : undefined;
}

/** The transaction's details with one value set, or removed when it is blank. */
export function withDetail(details: Record<string, string> | undefined, key: string, value: string): Record<string, string> | undefined {
  const { [key]: _old, ...rest } = details ?? {};
  const next = value.trim() ? { ...rest, [key]: value.trim() } : rest;
  return Object.keys(next).length > 0 ? next : undefined;
}

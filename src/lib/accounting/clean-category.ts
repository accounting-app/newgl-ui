// RIGHTTOOL #150 Clean Category Names
/** RightTool "Clean Category Names": "1234 Travel Expenses: Meals" becomes "1234 Meals" (the number of the top account, the name of the last one). */
export function cleanCategoryName(name: string): string {
  const parts = name.split(":").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return name;
  const number = /^(\d+)\s/.exec(parts[0]!)?.[1];
  const leaf = parts[parts.length - 1]!;
  return number && !/^\d/.test(leaf) ? `${number} ${leaf}` : leaf;
}

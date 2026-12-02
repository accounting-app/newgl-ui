// A saved bill has one category and one amount. Lines can only be combined
// when they all share that category; otherwise money would be booked wrongly.
export function singleBillCategory(lines: { categoryAccountId: string; amount: string }[]): { categoryAccountId: string } | { problem: string } {
  const used = lines.filter((line) => (Number(line.amount) || 0) !== 0);
  if (used.length === 0) return { problem: "Enter at least one line amount" };
  if (used.some((line) => !line.categoryAccountId)) return { problem: "Choose a category for every line with an amount" };
  if (new Set(used.map((line) => line.categoryAccountId)).size > 1) {
    return { problem: "A bill can only use one category for now. Save each category as its own bill." };
  }
  return { categoryAccountId: used[0].categoryAccountId };
}

// A bookmark's address said in words ("Account: Cash · Posted"), so nobody has to read a URL.

/** Turns an account id into its name; undefined when it isn't known. */
export type NameOf = (id: string) => string | undefined;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function words(value: string): string {
  const text = value.replace(/[-_]+/g, " ").trim();
  return text === text.toUpperCase() || text === text.toLowerCase() ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : text;
}

const LABELS: Record<string, string> = { status: "Status", type: "Type", saleType: "Type", date: "Dates", reportPeriod: "Period", compareTo: "Compare to", displayColumnsBy: "Columns", delivery: "Delivery", category: "Category", account: "Account", accountId: "Account", from: "From", to: "To", asOf: "As of" };

export function describeFilters(path: string, nameOf: NameOf): string[] {
  const params = new URLSearchParams(path.split("?")[1] ?? "");
  const found: string[] = [];
  for (const [name, value] of params) {
    if (!value) continue;
    if (name === "q") found.push(`Search “${value}”`);
    else if (name === "filter") {
      try {
        const find = (JSON.parse(value) as { find?: unknown }).find;
        found.push(typeof find === "string" && find ? `Search “${find}”` : "Filtered");
      } catch {
        found.push("Filtered");
      }
    } else if (name === "tab") found.push(words(value));
    else if (name === "accountingMethod") found.push(`${words(value)} basis`);
    else if (ID.test(value)) {
      // Ids mean nothing to a reader: show the name, or leave it out.
      const known = nameOf(value);
      if (known) found.push(`${LABELS[name] ?? "Account"}: ${known}`);
    } else if (LABELS[name]) found.push(`${LABELS[name]}: ${/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : words(value)}`);
  }
  return found;
}

/** The name suggested for a new bookmark: the page, plus its first filter so two views are told apart. */
export function suggestedLabel(page: string, filters: string[]): string {
  const first = filters[0]?.replace(/^[A-Za-z ]+: /, "");
  return (first ? `${page} – ${first}` : page).slice(0, 80);
}

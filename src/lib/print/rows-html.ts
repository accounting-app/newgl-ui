const escape = (value: string) => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A report (as the rows its table shows) as a plain HTML page for an email: heading lines, then the table. */
export function reportRowsHtml(headings: string[], rows: string[][]): string {
  const head = headings.filter(Boolean).map((h, i) => (i === 0 ? `<h2 style="margin:0 0 4px">${escape(h)}</h2>` : `<p style="margin:0 0 4px;color:#555">${escape(h)}</p>`)).join("");
  const body = rows
    .filter((r) => r.some((c) => c.trim() !== ""))
    .map((r) => `<tr>${r.map((c, i) => `<td style="padding:4px 8px;border-bottom:1px solid #e3e3e3;${i > 0 ? "text-align:right;" : ""}">${escape(c)}</td>`).join("")}</tr>`)
    .join("");
  return `<!doctype html><html><body style="font:13px/1.5 Arial,Helvetica,sans-serif;color:#111">${head}<table style="margin-top:12px;border-collapse:collapse;min-width:480px">${body}</table></body></html>`;
}

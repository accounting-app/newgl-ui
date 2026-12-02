// Export and Print for a list screen: the caller passes exactly what is on
// screen (headings and cell text), so the file matches the table.

export type ListData = { title: string; columns: string[]; rows: string[][] };

// A cell starting with = + @ (or a "-" that isn't a negative number) can run as
// a formula when the CSV is opened in a spreadsheet, so it is prefixed with '.
function safeCell(value: string): string {
  const risky = /^[=+@\t\r]/.test(value) || /^-(?![\d$.\-]|$)/.test(value);
  const text = risky ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv({ columns, rows }: ListData): string {
  return [columns, ...rows].map((row) => row.map(safeCell).join(",")).join("\r\n");
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function listPrintHtml({ title, columns, rows }: ListData, companyName: string): string {
  const cells = (row: string[], tag: "th" | "td") => `<tr>${row.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join("")}</tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
body{font:12px Arial,sans-serif;margin:24px;color:#111}h1{font-size:18px;margin:0 0 2px}p{margin:0 0 16px}
table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:6px 8px;text-align:left}th{text-transform:uppercase;font-size:10px}
</style></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(companyName)}</p>
<table><thead>${cells(columns, "th")}</thead><tbody>${rows.map((row) => cells(row, "td")).join("")}</tbody></table></body></html>`;
}

export function downloadCsv(data: ListData, fileName: string): void {
  // The BOM makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(["﻿", toCsv(data)], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

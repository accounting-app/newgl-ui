import { reportRowsHtml } from "@/lib/print/rows-html";

/** A report as it stood when it was added: the figures don't change afterwards. */
export type ManagementReport = { id: string; title: string; period: string; rows: string[][]; addedAt: string };

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One print job: a cover page listing the reports, then each on its own page. */
export function managementPrintHtml(companyName: string, packageTitle: string, reports: ManagementReport[]): string {
  const body = (html: string) => html.slice(html.indexOf(">", html.indexOf("<body")) + 1, html.lastIndexOf("</body>"));
  const cover = `<h1 style="margin:120px 0 8px">${escape(packageTitle)}</h1><p>${escape(companyName)}</p><ol>${reports.map((r) => `<li>${escape(r.title)} (${escape(r.period)})</li>`).join("")}</ol>`;
  const pages = reports.map((r) => `<div style="break-before:page">${body(reportRowsHtml([companyName, r.title, r.period], r.rows))}</div>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(packageTitle)}</title></head><body style="font:13px/1.5 Arial,Helvetica,sans-serif;color:#111">${cover}${pages.join("")}</body></html>`;
}

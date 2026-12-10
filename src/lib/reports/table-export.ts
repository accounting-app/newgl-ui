// Export and copy work from what the report shows, so a customized or collapsed report comes out the same way.

/** Rows of cell text from a rendered report table; a label cell can carry data-depth to keep the indentation. */
export function tableToRows(table: HTMLTableElement): string[][] {
  return [...table.rows].map((row) =>
    [...row.cells].map((cell, index) => {
      const text = (cell.textContent ?? "").replace(/\s+/g, " ").trim();
      const depth = Number(cell.dataset.depth ?? 0);
      return index === 0 && depth > 0 ? `${"  ".repeat(depth)}${text}` : text;
    })
  );
}

export function rowsToCsv(rows: string[][]): string {
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
}

export function rowsToTsv(rows: string[][]): string {
  return rows.map((row) => row.join("\t")).join("\n");
}

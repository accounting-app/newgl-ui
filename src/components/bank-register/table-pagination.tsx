type TablePaginationProps = {
  totalItems: number;
  currentPage: number;
  totalPages: number;
  start: number;
  end: number;
  onPageChange: (page: number) => void;
  // RIGHTTOOL #155 Copy Pagination Buttons To The Top
  /** RightTool's "Back To Top" -- shown next to the bottom pagination, where a long page has been scrolled. */
  onBackToTop?: () => void;
  /** Sits in a row with other content (no bottom margin). */
  inline?: boolean;
};

export function TablePagination({ totalItems, currentPage, totalPages, start, end, onPageChange, onBackToTop, inline = false }: TablePaginationProps) {
  const hasPages = totalItems > 0 && totalPages > 0;

  const buttonBaseClass = "text-sm transition-colors disabled:cursor-not-allowed disabled:text-[var(--color-text-disabled)]";
  const buttonClass = `${buttonBaseClass} text-[var(--color-link-text)] hover:enabled:underline`;

  function goTo(page: number) {
    if (!hasPages || page < 1 || page > totalPages || page === currentPage) return;
    onPageChange(page);
  }

  const atFirstPage = !hasPages || currentPage <= 1;
  const atLastPage = !hasPages || currentPage >= totalPages;

  return (
    <div className={`m-0 ${inline ? "" : "mb-5"} flex items-center justify-end gap-4 px-[5px] py-0`}>
      {onBackToTop ? (
        <button type="button" className="inline-flex h-8 items-center rounded-full border border-transparent bg-transparent px-3 text-sm font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-action-passive-subtle-hover)]" onClick={onBackToTop}>
          Back To Top
        </button>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-text-primary)]">
        <span>Go to:</span>
        {/* Not a control -- clicking the current page number is a no-op by
            definition, so this is display text, not a link pretending to
            be interactive. */}
        <span aria-current="page" className="text-[var(--color-text-disabled)]">{currentPage}</span>
        <span>of {totalPages}</span>
        <button type="button" disabled={atFirstPage} className={buttonClass} onClick={() => goTo(1)}>
          {"<"} First
        </button>
        <button type="button" disabled={atFirstPage} className={buttonClass} onClick={() => goTo(currentPage - 1)}>
          Previous
        </button>
        <span>
          {start}-{end} of {totalItems}
        </span>
        <button type="button" disabled={atLastPage} className={buttonClass} onClick={() => goTo(currentPage + 1)}>
          Next
        </button>
        <button type="button" disabled={atLastPage} className={buttonClass} onClick={() => goTo(totalPages)}>
          Last {">"}
        </button>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';

/**
 * Client-side paging so big tables render at most `itemsPerPage` rows instead
 * of the whole list. Keeps the DOM/native view tree small regardless of how
 * many products or transactions exist. Pair with <DataTable.Pagination/> using
 * the returned props.
 */
export default function usePagination(items, itemsPerPage = 10) {
  const [page, setPage] = useState(0);
  const total = items.length;
  const numberOfPages = Math.max(1, Math.ceil(total / itemsPerPage));

  // Clamp back into range when the underlying list shrinks (refresh, filter,
  // delete) so we never sit on an empty out-of-range page.
  useEffect(() => {
    if (page > numberOfPages - 1) setPage(0);
  }, [page, numberOfPages]);

  const safePage = Math.min(page, numberOfPages - 1);
  const from = safePage * itemsPerPage;
  const to = Math.min(from + itemsPerPage, total);

  const pageItems = useMemo(() => items.slice(from, from + itemsPerPage), [items, from, itemsPerPage]);

  return {
    page: safePage,
    setPage,
    pageItems,
    numberOfPages,
    from,
    to,
    total,
    itemsPerPage,
    hasPagination: total > itemsPerPage,
  };
}

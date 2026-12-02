import React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import api, { unwrap } from "@/lib/api";
import { DataTable } from "@/components/common/DataTable";
import { SearchInput } from "@/components/common/SearchInput";
import { useDebouncedValue } from "@/hooks/useDebounce";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";

export const LIST_PAGE_SIZE = 12;
export const LIST_PAGE_SIZE_OPTIONS = [12, 20, 50, 100];

export function useListQuery(key, endpoint, extraParams = {}) {
  const [params, setParams] = useSearchParams();
  const { branchId } = useActiveBranchFilter();

  // Infinite lists always start at page 1; subsequent pages are fetched as needed.
  const page = 1;
  const rawPageSize = Number(params.get("page_size") || LIST_PAGE_SIZE);
  const pageSize = LIST_PAGE_SIZE_OPTIONS.includes(rawPageSize) ? rawPageSize : LIST_PAGE_SIZE;

  const q = params.get("q") || "";
  const ordering = params.get("ordering") || "";

  const debouncedQ = useDebouncedValue(q, 300);

  const updateParams = React.useCallback(
    (updates) => {
      const next = new URLSearchParams(params);

      Object.entries(updates).forEach(([name, value]) => {
        if (value === undefined || value === null || value === "") {
          next.delete(name);
        } else {
          next.set(name, String(value));
        }
      });

      setParams(next);
    },
    [params, setParams],
  );

  const setPage = React.useCallback(
    (nextPage) => {
      updateParams({
        page: Math.max(1, Number(nextPage) || 1),
      });
    },
    [updateParams],
  );

  const setPageSize = React.useCallback(
    (size) => {
      const value = Number(size);
      updateParams({ page_size: LIST_PAGE_SIZE_OPTIONS.includes(value) ? value : LIST_PAGE_SIZE, page: 1 });
    },
    [updateParams],
  );

  const setQ = React.useCallback(
    (value) => {
      updateParams({
        q: value,
        page: 1,
      });
    },
    [updateParams],
  );

  const setOrdering = React.useCallback(
    (value) => {
      updateParams({
        ordering: value,
        page: 1,
      });
    },
    [updateParams],
  );

  const setFilter = React.useCallback(
    (name, value) => {
      updateParams({
        [name]: value,
        page: 1,
      });
    },
    [updateParams],
  );

  const getFilter = React.useCallback(
    (name) => params.get(name) || "",
    [params],
  );

  const requestParams = React.useMemo(() => {
    const urlParams = Object.fromEntries(params.entries());

    delete urlParams.q;
    delete urlParams.page;

    return {
      ...urlParams,

      search: debouncedQ || undefined,

      q: debouncedQ || undefined,

      page,

      page_size: pageSize,

      ordering: ordering || undefined,

      ...extraParams,
    };
  }, [params, debouncedQ, page, pageSize, ordering, extraParams]);

  const infiniteQuery = useInfiniteQuery({
    queryKey: [key, endpoint, branchId ?? "unselected", requestParams],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const response = await api.get(endpoint, {
        params: { ...requestParams, page: pageParam },
        headers: branchId != null ? { "X-Branch-ID": String(branchId) } : undefined,
      });
      return unwrap(response);
    },
    // Do not cross branch boundaries or overwrite older pages while loading.
    getNextPageParam: (lastPage, pages) => {
      if (!lastPage || !Array.isArray(lastPage.results)) return undefined;
      if (lastPage.results.length === 0) return undefined;
      if (lastPage.next) return pages.length + 1;
      const count = Number(lastPage.count);
      if (Number.isFinite(count) && pages.flatMap((p) => p.results || []).length < count) {
        return pages.length + 1;
      }
      return undefined;
    },
  });

  // Preserve the existing query.data.results/count contract across listing pages.
  const flattenedData = React.useMemo(() => {
    const pages = infiniteQuery.data?.pages;
    if (!pages?.length) return undefined;
    const first = pages[0];
    if (!Array.isArray(first?.results)) return first;
    return {
      ...first,
      results: pages.flatMap((chunk) => Array.isArray(chunk?.results) ? chunk.results : []),
      count: Number(first.count) || 0,
    };
  }, [infiniteQuery.data]);
  const query = { ...infiniteQuery, data: flattenedData };

  return {
    query,

    page,

    pageSize,
    setPageSize,

    q,

    ordering,

    setPage,

    setQ,

    setOrdering,

    setFilter,

    getFilter,
  };
}

export { DataTable, SearchInput };


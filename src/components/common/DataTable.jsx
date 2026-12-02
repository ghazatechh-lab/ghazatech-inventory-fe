import React from "react";
import { useSearchParams } from "react-router-dom";
import { useIsFetching } from "@tanstack/react-query";
import {
  ArrowDown01,
  ArrowDown10,
  ArrowDownAZ,
  ArrowDownZA,
  ArrowUpDown,
  CalendarArrowDown,
  CalendarArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleCheckBig,
  CircleMinus,
  ListFilter,
} from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const DEFAULT_LIST_PAGE_SIZE = 12;

const NON_SORTABLE_KEYS = new Set(["actions", "action", "select", "checkbox"]);

// Apply the same alignment to the header, sort control and row values.
// A column can override the default using align or meta.align.
const LEFT_ALIGNED_KEYS = /(^|_)(name|product|description|details|employee|customer|supplier|vehicle|driver|purpose|route|notes|address|title)(_|$)/i;

const getColumnAlignment = (column) => {
  const explicit = column.align ?? column.meta?.align;
  if (["left", "center", "right"].includes(explicit)) return explicit;

  const key = String(column.key ?? "");
  if (LEFT_ALIGNED_KEYS.test(key)) return "left";
  if (["currency", "amount", "quantity", "number"].includes(column.sortType)) {
    return "right";
  }
  // IDs, short codes, dates, categories, status, rack and actions are centered.
  return "center";
};

const alignmentStyles = {
  left: { text: "text-left", flex: "justify-start" },
  center: { text: "text-center", flex: "justify-center" },
  right: { text: "text-right", flex: "justify-end" },
};

const DEFAULT_STATUS_ORDER = [
  "DRAFT",
  "PENDING",
  "REQUESTED",
  "APPROVED",
  "CONFIRMED",
  "PROCESSING",
  "DISPATCHED",
  "IN_TRANSIT",
  "PARTIALLY_RECEIVED",
  "RECEIVED",
  "COMPLETED",
  "PAID",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
  "CANCELLED",
  "VOID",
  "FAILED",
];

const getNestedValue = (object, path) => {
  if (!object || !path) {
    return undefined;
  }

  return String(path)
    .split(".")
    .reduce((value, key) => value?.[key], object);
};

const toTimestamp = (value) => {
  if (!value) {
    return 0;
  }

  const timestamp = Date.parse(value);

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const number = Number(value);

  return Number.isNaN(number) ? 0 : number;
};

const normalizeText = (value) =>
  String(value ?? "")
    .trim()
    .toLocaleLowerCase();

const normalizeStatus = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");

const compareText = (left, right) =>
  normalizeText(left).localeCompare(normalizeText(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });

const compareStatus = (left, right, statusOrder) => {
  const leftStatus = normalizeStatus(left);
  const rightStatus = normalizeStatus(right);

  const order = (statusOrder?.length ? statusOrder : DEFAULT_STATUS_ORDER).map(
    normalizeStatus,
  );

  const leftIndex = order.indexOf(leftStatus);
  const rightIndex = order.indexOf(rightStatus);

  if (leftIndex !== -1 || rightIndex !== -1) {
    const safeLeft = leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex;

    const safeRight = rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex;

    if (safeLeft !== safeRight) {
      return safeLeft - safeRight;
    }
  }

  return compareText(leftStatus, rightStatus);
};

const compareValues = (left, right, column) => {
  const sortType = column.sortType || "text";

  if (typeof column.compare === "function") {
    return column.compare(left, right);
  }

  switch (sortType) {
    case "number":
    case "quantity":
    case "amount":
    case "currency":
      return toNumber(left) - toNumber(right);

    case "date":
    case "datetime":
    case "time":
      return toTimestamp(left) - toTimestamp(right);

    case "boolean":
    case "active":
      return Number(Boolean(right)) - Number(Boolean(left));

    case "status":
      return compareStatus(left, right, column.statusOrder);

    case "text":
    default:
      return compareText(left, right);
  }
};

const pageNumbers = (current, totalPages) => {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const start = Math.max(1, Math.min(current - 2, totalPages - 4));

  return Array.from({ length: 5 }, (_, index) => start + index);
};

const getSortLabels = (column) => {
  const sortType = column.sortType || "text";

  switch (sortType) {
    case "number":
    case "quantity":
    case "amount":
    case "currency":
      return {
        ascending: "Lowest first",
        descending: "Highest first",
      };

    case "date":
    case "datetime":
    case "time":
      return {
        ascending: "Oldest first",
        descending: "Newest first",
      };

    case "status":
      return {
        ascending: "Status order ascending",
        descending: "Status order descending",
      };

    case "boolean":
    case "active":
      return {
        ascending: "Active first",
        descending: "Inactive first",
      };

    case "text":
    default:
      return {
        ascending: "A to Z",
        descending: "Z to A",
      };
  }
};

function SortIcon({ column, ascending, descending }) {
  const sortType = column.sortType || "text";

  if (!ascending && !descending) {
    return <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />;
  }

  switch (sortType) {
    case "number":
    case "quantity":
    case "amount":
    case "currency":
      return ascending ? (
        <ArrowDown01 className="h-3.5 w-3.5 text-blue-400" />
      ) : (
        <ArrowDown10 className="h-3.5 w-3.5 text-blue-400" />
      );

    case "date":
    case "datetime":
    case "time":
      return ascending ? (
        <CalendarArrowUp className="h-3.5 w-3.5 text-blue-400" />
      ) : (
        <CalendarArrowDown className="h-3.5 w-3.5 text-blue-400" />
      );

    case "status":
      return <ListFilter className="h-3.5 w-3.5 text-blue-400" />;

    case "boolean":
    case "active":
      return ascending ? (
        <CircleCheckBig className="h-3.5 w-3.5 text-blue-400" />
      ) : (
        <CircleMinus className="h-3.5 w-3.5 text-blue-400" />
      );

    case "text":
    default:
      return ascending ? (
        <ArrowDownAZ className="h-3.5 w-3.5 text-blue-400" />
      ) : (
        <ArrowDownZA className="h-3.5 w-3.5 text-blue-400" />
      );
  }
}

/**
 * Shared listing table.
 *
 * Column configuration:
 *
 * {
 *   key: "created_at",
 *   header: "Created",
 *   sortKey: "created_at",
 *   sortType: "datetime",
 * }
 *
 * Supported sortType values:
 * - text
 * - number
 * - quantity
 * - amount
 * - currency
 * - date
 * - datetime
 * - time
 * - status
 * - boolean
 * - active
 *
 * For status sorting, an optional custom order can be supplied:
 *
 * {
 *   key: "status",
 *   sortType: "status",
 *   statusOrder: [
 *     "DRAFT",
 *     "APPROVED",
 *     "COMPLETED",
 *     "CANCELLED",
 *   ],
 * }
 */
export function DataTable({
  columns,
  showAuditColumns = true,
  data = [],
  isLoading,
  page = 1,
  pageSize = DEFAULT_LIST_PAGE_SIZE,
  total = 0,
  onPageChange,
  emptyTitle,
  emptyDescription,
  rowKey = "id",
  onRowClick,
  testId = "data-table",
  error = null,
  onRetry,
  pageSizeOptions = [12, 20, 50, 100],
  onPageSizeChange,
  infiniteScroll = false,
  hasMore = false,
  onLoadMore,
  isLoadingMore = false,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [localVisibleCount, setLocalVisibleCount] = React.useState(DEFAULT_LIST_PAGE_SIZE);
  const loadMoreRef = React.useRef(null);
  const loadMoreLock = React.useRef(false);
  const fetchingCount = useIsFetching();
  // Listings without an explicit loading prop still show skeletons on initial load.
  // Explicit props take precedence, so unrelated background fetches cannot hide rows.
  const loading = typeof isLoading === "boolean"
    ? isLoading
    : fetchingCount > 0 && (!Array.isArray(data) || data.length === 0);
  const selectedLocalPageSize = Number(searchParams.get("page_size"));
  const effectivePageSize = !onPageChange && [12, 20, 50, 100].includes(selectedLocalPageSize)
    ? selectedLocalPageSize
    : Math.max(1, Number(pageSize) || DEFAULT_LIST_PAGE_SIZE);
  const changePageSize = onPageSizeChange || (!onPageChange
    ? (size) => {
        const next = new URLSearchParams(searchParams);
        next.set("page_size", String(size));
        next.set("page", "1");
        setSearchParams(next);
      }
    : undefined);

  // Cross-module actor fields supplied by the API audit middleware. Historical
  // records without an authenticated actor stay explicitly unidentified.
  const displayColumns = React.useMemo(() => {
    const next = [...columns];
    if (!showAuditColumns) return next;
    const actorColumns = [
      ["added_by_display", "Added By", "added_by_name", "created_by", "added_by"],
      ["updated_by_display", "Updated By", "updated_by_name", "updated_by"],
    ];
    const resolveName = (record, keys) => {
      for (const key of keys) {
        const value = record?.[key];
        if (typeof value === "string" && value.trim() && !/^\d+$/.test(value.trim())) return value;
        if (value && typeof value === "object") {
          const name = value.full_name || value.name || value.username || value.email;
          if (name) return name;
        }
      }
      return "Not recorded";
    };
    const actionIndex = next.findIndex((column) => ["actions", "action"].includes(column.key));
    let index = actionIndex < 0 ? next.length : actionIndex;
    for (const [key, header, ...fallbacks] of actorColumns) {
      if (next.some((col) => [key, ...fallbacks].includes(col.key))) continue;
      next.splice(index++, 0, {
        key, header, sortable: false, align: "left",
        cell: (record) => {
          const label = resolveName(record, fallbacks);
          return <span className={label === "Not recorded" ? "text-slate-400" : "font-medium"}>{label}</span>;
        },
      });
    }
    return next;
  }, [columns, showAuditColumns]);

  const ordering = searchParams.get("ordering") || "";

  const isServerPaginated = typeof onPageChange === "function" || infiniteScroll;
  const scrollMode = infiniteScroll || !onPageChange;

  const currentPage = Math.max(1, Number(page) || 1);

  const setOrdering = (nextOrdering) => {
    const next = new URLSearchParams(searchParams);

    if (nextOrdering) {
      next.set("ordering", nextOrdering);
    } else {
      next.delete("ordering");
    }

    next.set("page", "1");
    setSearchParams(next);
  };

  const handleSort = (column) => {
    const sortKey = column.sortKey || column.key;

    if (
      column.sortable === false ||
      !sortKey ||
      NON_SORTABLE_KEYS.has(sortKey)
    ) {
      return;
    }

    if (ordering === sortKey) {
      setOrdering(`-${sortKey}`);
      return;
    }

    if (ordering === `-${sortKey}`) {
      setOrdering("");
      return;
    }

    setOrdering(sortKey);
  };

  const sortedData = React.useMemo(() => {
    if (!ordering || !Array.isArray(data)) {
      return data;
    }

    const descending = ordering.startsWith("-");

    const sortKey = descending ? ordering.slice(1) : ordering;

    const column = displayColumns.find(
      (item) => (item.sortKey || item.key) === sortKey,
    );

    if (!column) {
      return data;
    }

    return [...data].sort((left, right) => {
      const leftValue = column.sortValue
        ? column.sortValue(left)
        : getNestedValue(left, column.valueKey || sortKey);

      const rightValue = column.sortValue
        ? column.sortValue(right)
        : getNestedValue(right, column.valueKey || sortKey);

      const comparison = compareValues(leftValue, rightValue, column);

      return descending ? -comparison : comparison;
    });
  }, [data, displayColumns, ordering]);

  const effectiveTotal = isServerPaginated
    ? Number(total) || 0
    : sortedData.length;

  const totalPages = Math.max(1, Math.ceil(effectiveTotal / effectivePageSize));
  React.useEffect(() => {
    setLocalVisibleCount(effectivePageSize);
  }, [effectivePageSize, ordering]);

  // IntersectionObserver responds to the scrolling document, with no window scroll listener.
  React.useEffect(() => {
    if (!scrollMode || loading || isLoadingMore) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || loadMoreLock.current) return;
      if (infiniteScroll) {
        if (!hasMore || typeof onLoadMore !== "function") return;
        loadMoreLock.current = true;
        onLoadMore();
      } else {
        setLocalVisibleCount((count) => Math.min(effectiveTotal, count + effectivePageSize));
      }
    }, { rootMargin: "280px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollMode, infiniteScroll, hasMore, loading, isLoadingMore, onLoadMore, effectiveTotal, effectivePageSize, localVisibleCount]);
  React.useEffect(() => { if (!isLoadingMore) loadMoreLock.current = false; }, [isLoadingMore]);

  const safePage = Math.min(currentPage, totalPages);

  const visibleData = React.useMemo(() => {
    if (isServerPaginated) {
      return sortedData;
    }

    if (scrollMode) return sortedData.slice(0, localVisibleCount);
    const start = (safePage - 1) * effectivePageSize;
    return sortedData.slice(start, start + effectivePageSize);
  }, [isServerPaginated, sortedData, safePage, effectivePageSize, scrollMode, localVisibleCount]);

  const changePage = (nextPage) => {
    const resolvedPage = Math.max(1, Math.min(nextPage, totalPages));

    if (isServerPaginated) {
      onPageChange(resolvedPage);
      return;
    }

    const next = new URLSearchParams(searchParams);

    next.set("page", String(resolvedPage));

    setSearchParams(next);
  };

  const firstVisible = effectiveTotal ? (scrollMode ? 1 : (safePage - 1) * effectivePageSize + 1) : 0;
  const lastVisible = scrollMode ? Math.min(visibleData.length, effectiveTotal) : Math.min(safePage * effectivePageSize, effectiveTotal);

  return (
    <div className="card-surface ghaza-data-table overflow-hidden" data-testid={testId} aria-busy={loading}>
      {loading ? (
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2 text-xs font-medium text-slate-500 dark:border-white/10 dark:text-slate-300" role="status" aria-live="polite">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          Loading records…
        </div>
      ) : null}
      <div className="ghaza-table-scroll w-full overflow-x-auto">
        <Table className="w-full min-w-max table-auto">
          <TableHeader>
            <TableRow className="border-white/5 hover:bg-transparent">
              {displayColumns.map((column) => {
                const sortKey = column.sortKey || column.key;
                const alignment = alignmentStyles[getColumnAlignment(column)];

                const sortable =
                  column.sortable !== false &&
                  Boolean(sortKey) &&
                  !NON_SORTABLE_KEYS.has(sortKey);

                const ascending = ordering === sortKey;

                const descending = ordering === `-${sortKey}`;

                const labels = getSortLabels(column);

                const nextLabel = ascending
                  ? labels.descending
                  : descending
                    ? "Clear sorting"
                    : labels.ascending;

                return (
                  <TableHead
                    key={column.key}
                    aria-sort={
                      ascending
                        ? "ascending"
                        : descending
                          ? "descending"
                          : "none"
                    }
                    className={cn(
                      "whitespace-nowrap py-3 text-xs font-semibold tracking-[0.015em] text-slate-600 dark:text-slate-300",
                      alignment.text,
                      column.headerClassName,
                      column.className,
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(column)}
                        className={cn(
                          "inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap rounded-md px-1 py-1 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-white/10 dark:hover:text-white",
                          "w-full",
                          alignment.flex,
                        )}
                        title={`${column.header}: ${nextLabel}`}
                        aria-label={`Sort ${column.header}: ${nextLabel}`}
                      >
                        <span>{column.header}</span>

                        <SortIcon
                          column={column}
                          ascending={ascending}
                          descending={descending}
                        />
                      </button>
                    ) : (
                      <div className={cn("flex w-full items-center", alignment.flex)}>
                        {column.header}
                      </div>
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              Array.from({ length: Math.min(effectivePageSize, 5) }, (_, skeletonIndex) => (
                <TableRow key={`loading-${skeletonIndex}`} aria-hidden="true">
                  {displayColumns.map((column, columnIndex) => (
                    <TableCell key={`${column.key}-${columnIndex}`}>
                      <div className="h-4 w-full max-w-40 animate-pulse rounded bg-slate-200/80 dark:bg-slate-700/70" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : error ? (
              <TableRow>
                <TableCell colSpan={displayColumns.length}>
                  <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Unable to load records</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{typeof error === "string" ? error : error?.message || "Please try again."}</p>
                    {typeof onRetry === "function" && <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry</Button>}
                  </div>
                </TableCell>
              </TableRow>
            ) : visibleData.length ? (
              visibleData.map((row, index) => (
                <TableRow
                  key={row[rowKey] ?? index}
                  className={cn(
                    "table-row-hover border-slate-100 dark:border-white/10",
                    onRowClick && "cursor-pointer",
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  data-testid={`row-${row[rowKey] ?? index}`}
                >
                  {displayColumns.map((column) => {
                    const alignment = alignmentStyles[getColumnAlignment(column)];
                    return (
                      <TableCell
                        key={column.key}
                        className={cn(
                          "py-3 align-middle text-sm text-slate-700 dark:text-slate-200",
                          NON_SORTABLE_KEYS.has(column.key) && "whitespace-nowrap",
                          alignment.text,
                          column.className,
                        )}
                      >
                        <div className={cn("flex w-full min-w-0 items-center", alignment.flex)}>
                          {column.cell
                            ? column.cell(row)
                            : getNestedValue(row, column.key)}
                        </div>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={displayColumns.length}>
                  <EmptyState
                    title={emptyTitle}
                    description={emptyDescription}
                  />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {scrollMode && (infiniteScroll ? hasMore : localVisibleCount < effectiveTotal) ? (
        <div ref={loadMoreRef} role="status" aria-live="polite" className="flex justify-center border-t border-slate-200 py-4 text-xs text-slate-500 dark:border-white/10 dark:text-slate-300">
          {isLoadingMore ? <span className="inline-flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /> Loading more records…</span> : "Scroll down to load more"}
        </div>
      ) : null}
      <div className="ghaza-table-footer flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-white/10 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <div>
          Showing {firstVisible}
          {"\u2013"}
          {lastVisible} of {effectiveTotal}
          {typeof changePageSize === "function" ? (
            <label className="ml-3 inline-flex items-center gap-2">
              <span>Rows per page</span>
              <select
                aria-label="Rows per page"
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                value={effectivePageSize}
                onChange={(event) => changePageSize(Number(event.target.value))}
              >
                {[...new Set([...pageSizeOptions, effectivePageSize])].sort((a, b) => a - b).map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>
          ) : (
            <span className="ml-2 text-slate-500 dark:text-slate-400">
              {"\u00B7"} {effectivePageSize} entries per page
            </span>
          )}
        </div>

        {!scrollMode ? <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => changePage(1)}
            title="First page"
            aria-label="First page"
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => changePage(safePage - 1)}
            data-testid="pagination-prev"
            title="Previous page"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          {pageNumbers(safePage, totalPages).map((pageNumber) => (
            <Button
              key={pageNumber}
              type="button"
              variant={pageNumber === safePage ? "secondary" : "ghost"}
              size="sm"
              className="min-w-8 font-numeric"
              aria-label={`Page ${pageNumber}`}
              aria-current={pageNumber === safePage ? "page" : undefined}
              onClick={() => changePage(pageNumber)}
            >
              {pageNumber}
            </Button>
          ))}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => changePage(safePage + 1)}
            data-testid="pagination-next"
            title="Next page"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => changePage(totalPages)}
            title="Last page"
            aria-label="Last page"
          >
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div> : <span>{lastVisible} loaded{lastVisible >= effectiveTotal ? " · All records loaded" : " · Scroll for more"}</span>}
      </div>
    </div>
  );
}

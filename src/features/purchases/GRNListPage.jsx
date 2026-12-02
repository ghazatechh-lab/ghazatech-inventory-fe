import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Plus, RefreshCcw } from "lucide-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { InfiniteScrollTrigger } from "@/components/common/InfiniteScrollTrigger";
import api from "@/lib/api";
import { PageHeader } from "./PurchasePageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListingRowActions } from "@/components/common/ListingRowActions";
import { CurrencyText, DateText } from "@/components/common/CurrencyText";
import { StatusBadge } from "@/components/common/StatusBadge";
import { normalizeApiResponse, rowsFromPayload } from "./purchaseUi";
import { usePurchaseBranchScope } from "./usePurchaseBranchScope";

const DEFAULT_PAGE_SIZE = 12;

export default function GRNListPage() {
  const [PAGE_SIZE, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const { listBranchParams } = usePurchaseBranchScope();

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = React.useMemo(
    () => ({
      page: 1,
      page_size: PAGE_SIZE,
      ...listBranchParams,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    }),
    [page, debouncedSearch, listBranchParams, PAGE_SIZE],
  );

  const query = useInfiniteQuery({
    queryKey: ["/purchases/grn/", params],
    queryFn: async ({ pageParam }) => {
      const response = await api.get("/purchases/grn/", {
        params: { ...params, page: pageParam },
        skipGlobalErrorToast: true,
      });
      return normalizeApiResponse(response);
    },
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const items = rowsFromPayload(last);
      const loaded = pages.reduce((count, item) => count + rowsFromPayload(item).length, 0);
      return items.length && (last?.next || Number(last?.count || last?.total) > loaded) ? pages.length + 1 : undefined;
    },
    staleTime: 0,
    retry: false,
    refetchOnMount: "always",
  });

  const payload = query.data?.pages?.[0] || {};
  const rows = (query.data?.pages || []).flatMap(rowsFromPayload);
  const total = Number(payload.count || payload.total || rows.length);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns = [
    {
      key: "grn_number",
      header: "GRN #",
      cell: (row) => (
        <Link
          className="font-medium text-blue-600 hover:underline"
          to={`/purchases/grn/${row.resource_key || row.id}`}
        >
          {row.grn_number || `GRN ${row.resource_key || row.id}`}
        </Link>
      ),
    },
    {
      key: "po_number",
      header: "Purchase Order",
      cell: (row) => row.po_number || "—",
    },
    {
      key: "supplier_name",
      header: "Supplier",
      cell: (row) => row.supplier_name || "—",
    },
    {
      key: "branch_name",
      header: "Branch",
      cell: (row) => row.branch_name || "—",
    },
    {
      key: "received_date",
      header: "Received Date",
      cell: (row) =>
        row.received_date ? <DateText value={row.received_date} /> : "—",
    },
    {
      key: "item_count",
      header: "Items",
      align: "right",
      cell: (row) => row.item_count ?? row.items?.length ?? 0,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.status || (row.is_confirmed ? "CONFIRMED" : "DRAFT")}
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (row) => (
        <ListingRowActions
          viewTo={`/purchases/grn/${row.resource_key || row.id}`}
          editTo={`/purchases/grn/${row.resource_key || row.id}/edit`}
          deleteUrl={`/purchases/grn/${row.resource_key || row.id}/`}
          queryKey="purchases-grn"
          itemLabel={row.grn_number || "GRN"}
        />
      ),
    },
  ];

  return (
    <div className="purchase-module-page purchase-workspace space-y-6">
      
      <div className="mb-3 flex justify-end">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          Rows per page
          <select aria-label="Rows per page" value={PAGE_SIZE}
            onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            {[12, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div><PageHeader
        showSourceFilter
        title="Goods Received Notes"
        subtitle="Manage purchase receipts, QC, accepted quantities, and uploaded documents."
        actions={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              <RefreshCcw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            <Button asChild>
              <Link to="/purchases/grn/new">
                <Plus className="mr-2 h-4 w-4" />
                New
              </Link>
            </Button>
          </div>
        }
      />

      <div className="rounded-2xl border bg-card p-4">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search goods received notes"
        />
      </div>

      {query.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700">
          <div className="flex gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5" />
            <div>
              <p className="font-semibold">
                Unable to load goods received notes
              </p>
              <p className="mt-1 text-sm">
                {query.error?.response?.data?.detail ||
                  query.error?.response?.data?.message ||
                  query.error?.message}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="overflow-x-auto">
          <table className="min-w-[1200px] w-full text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide ${column.align === "right" ? "text-right" : "text-left"}`}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b last:border-b-0">
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-4 py-4 ${column.align === "right" ? "text-right" : "text-left"}`}
                    >
                      {column.cell
                        ? column.cell(row)
                        : (row[column.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}

              {query.isLoading ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="p-12 text-center text-muted-foreground"
                  >
                    Loading...
                  </td>
                </tr>
              ) : null}

              {!query.isLoading && !query.isError && !rows.length ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="p-12 text-center text-muted-foreground"
                  >
                    No records found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <InfiniteScrollTrigger
          hasMore={query.hasNextPage}
          isFetchingMore={query.isFetchingNextPage}
          fetchMore={query.fetchNextPage}
          loaded={rows.length}
          total={total}
        />
      </div>
    </div>
  );
}


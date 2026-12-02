import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Download, FilterX, Plus, RefreshCcw } from "lucide-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import api, { unwrap } from "@/lib/api";
import { PageHeader } from "./PurchasePageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListingRowActions } from "@/components/common/ListingRowActions";
import { CurrencyText, DateText } from "@/components/common/CurrencyText";
import { StatusBadge } from "@/components/common/StatusBadge";
import { InfiniteScrollTrigger } from "@/components/common/InfiniteScrollTrigger";
import { usePurchaseBranchScope } from "@/features/purchases/usePurchaseBranchScope";
import { useSupplierUrlFilter } from "@/hooks/useSupplierUrlFilter";
import { normalizeApiResponse, rowsFromPayload } from "./purchaseUi";

const downloadCsv = (filename, headers, rows) => {
  const escapeCell = (value) => {
    const text = value === null || value === undefined ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };

  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const DEFAULT_PAGE_SIZE = 12;

const normalizeList = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.results)) return value.results;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.data?.results)) return value.data.results;
  return [];
};

export default function SupplierPaymentListPage() {
  const [PAGE_SIZE, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const { listBranchParams: branchParams } = usePurchaseBranchScope();

  const { supplierId, supplierParams, setSupplierId, clearSupplierFilter } =
    useSupplierUrlFilter();

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setPage(1);
  }, [supplierId]);

  const { data: suppliersResponse } = useQuery({
    queryKey: ["supplier-payment-filter-suppliers"],

    queryFn: async () =>
      unwrap(
        await api.get("/suppliers/", {
          params: {
            page_size: 500,
            is_active: true,
            ordering: "supplier_name",
          },
          skipGlobalErrorToast: true,
        }),
      ),

    staleTime: 30_000,
    retry: false,
  });

  const suppliers = React.useMemo(
    () => normalizeList(suppliersResponse),
    [suppliersResponse],
  );

  const selectedSupplier = React.useMemo(
    () =>
      suppliers.find((supplier) => String(supplier.id) === String(supplierId)),
    [suppliers, supplierId],
  );

  const params = React.useMemo(
    () => ({
      ...branchParams,
      ...supplierParams,
      page: 1,
      page_size: PAGE_SIZE,
      ...(debouncedSearch
        ? {
            search: debouncedSearch,
          }
        : {}),
    }),
    [branchParams, supplierParams, page, debouncedSearch, PAGE_SIZE],
  );

  const query = useInfiniteQuery({
    queryKey: ["/purchases/supplier-payments/", params],

    queryFn: async ({ pageParam }) => {
      const response = await api.get("/purchases/supplier-payments/", {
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


  const exportRows = () => {
    downloadCsv(
      `supplier-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Payment #",
        "Supplier",
        "Date",
        "Method",
        "Reference",
        "Amount",
        "Currency",
        "Status",
      ],
      rows.map((row) => [
        row.payment_number || `Payment ${row.resource_key || row.id}`,
        row.supplier_name || "",
        row.payment_date || "",
        row.payment_method_display || row.payment_method || "",
        row.reference_number || "",
        row.amount ?? 0,
        row.currency || "AED",
        row.status || "POSTED",
      ]),
    );
  };

  const columns = React.useMemo(
    () => [
      {
        key: "source_branch_code",
        header: "Source Branch",
        sortable: false,
        cell: (row) =>
          row.source_branch_code || row.branch_code || row.branch_name || "—",
      },
      {
        key: "payment_number",
        header: "Payment #",

        cell: (row) => (
          <Link
            className="font-medium text-blue-600 hover:underline"
            to={`/purchases/supplier-payments/${row.resource_key || row.id}`}
          >
            {row.payment_number || `Payment ${row.resource_key || row.id}`}
          </Link>
        ),
      },
      {
        key: "supplier_name",
        header: "Supplier",

        cell: (row) => row.supplier_name || "—",
      },
      {
        key: "payment_date",
        header: "Date",

        cell: (row) =>
          row.payment_date ? <DateText value={row.payment_date} /> : "—",
      },
      {
        key: "payment_method",
        header: "Method",

        cell: (row) =>
          row.payment_method_display || row.payment_method || "—",
      },
      {
        key: "reference_number",
        header: "Reference",

        cell: (row) => row.reference_number || "—",
      },
      {
        key: "amount",
        header: "Amount",
        align: "right",

        cell: (row) => (
          <CurrencyText value={row.amount} currency={row.currency || "AED"} />
        ),
      },
      {
        key: "status",
        header: "Status",

        cell: (row) => <StatusBadge status={row.status || "POSTED"} />,
      },
      {
        key: "actions",
        header: "Actions",
        align: "right",

        cell: (row) => (
          <ListingRowActions
            viewTo={`/purchases/supplier-payments/${row.resource_key || row.id}`}
            editTo={`/purchases/supplier-payments/${row.resource_key || row.id}/edit`}
            deleteUrl={`/purchases/supplier-payments/${row.resource_key || row.id}/`}
            queryKey="supplier-payments"
            itemLabel={row.payment_number || "payment"}
          />
        ),
      },
    ],
    [],
  );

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
        title="Supplier Payments"
        subtitle="Track supplier payments, allocations, payment methods, and supporting files."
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

            <Button type="button" variant="outline" onClick={exportRows}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>

            <Button asChild>
              <Link
                to={
                  supplierId
                    ? `/purchases/supplier-payments/new?supplier=${encodeURIComponent(
                        supplierId,
                      )}`
                    : "/purchases/supplier-payments/new"
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                New
              </Link>
            </Button>
          </div>
        }
      />

      {supplierId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
          <span>
            Showing payments for{" "}
            <strong>
              {selectedSupplier?.supplier_name || `supplier ID ${supplierId}`}
            </strong>
            .
          </span>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={clearSupplierFilter}
          >
            <FilterX className="mr-2 h-4 w-4" />
            Clear Supplier Filter
          </Button>
        </div>
      ) : null}

      <div className="rounded-2xl border bg-card p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_300px]">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search supplier payments"
          />

          <Select
            value={supplierId || "all"}
            onValueChange={(value) =>
              setSupplierId(value === "all" ? "" : value)
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All suppliers" />
            </SelectTrigger>

            <SelectContent className="max-h-72">
              <SelectItem value="all">All suppliers</SelectItem>

              {suppliers.map((supplier) => (
                <SelectItem key={supplier.id} value={String(supplier.id)}>
                  {supplier.supplier_name || supplier.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {query.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700">
          <div className="flex gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5" />

            <div>
              <p className="font-semibold">Unable to load supplier payments</p>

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
          <table className="w-full min-w-[1200px] text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide ${
                      column.align === "right" ? "text-right" : "text-left"
                    }`}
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
                      className={`px-4 py-4 ${
                        column.align === "right" ? "text-right" : "text-left"
                      }`}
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
                    {supplierId
                      ? "No payments found for this supplier."
                      : "No records found."}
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

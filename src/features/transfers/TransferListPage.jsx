import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowRightLeft,
  Boxes,
  CheckCircle2,
  Clock3,
  Plus,
  RefreshCcw,
  Search,
  Warehouse,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataTable, SearchInput, useListQuery } from "@/hooks/useListQuery";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import { StatusBadge } from "@/components/common/StatusBadge";
import { CurrencyText, DateText } from "@/components/common/CurrencyText";

function MetricCard({
  label,
  value,
  description,
  icon: Icon,
  tone = "default",
}) {
  const toneMap = {
    default: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300",
    warning:
      "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300",
    success:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
  };

  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-950/70">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-muted-foreground">
            {label}
          </p>

          <p className="mt-2 text-3xl font-extrabold tracking-tight">{value}</p>

          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {description}
          </p>
        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
            toneMap[tone] || toneMap.default
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </article>
  );
}

export default function TransferListPage() {
  const { branchId, branchParams } = useActiveBranchFilter();

  const { query, page, setPage, q, setQ, pageSize, setPageSize} = useListQuery(
    "transfers",
    "/transfers/",
    branchParams,
  );

  const payload = query.data || {
    results: [],
    count: 0,
  };

  const rows = React.useMemo(
    () => (Array.isArray(payload.results) ? payload.results : []),
    [payload.results],
  );

  const summary = React.useMemo(
    () => ({
      total: Number(payload.count || 0),
      pending: rows.filter((row) =>
        ["DRAFT", "REQUESTED", "APPROVED", "IN_TRANSIT", "DISPATCHED"].includes(
          String(row.status || "").toUpperCase(),
        ),
      ).length,
      completed: rows.filter((row) =>
        ["RECEIVED", "COMPLETED"].includes(
          String(row.status || "").toUpperCase(),
        ),
      ).length,
    }),
    [payload.count, rows],
  );

  const columns = React.useMemo(
    () => [
      {
        key: "transfer_number",
        header: "Transfer #",
        sortKey: "transfer_number",
        sortType: "text",

        cell: (row) => (
          <Link
            to={`/transfers/${row.id}`}
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {row.transfer_number || "—"}
          </Link>
        ),
      },
      {
        key: "from_branch",
        header: "From Branch",
        sortKey: "from_branch__branch_name",
        sortType: "text",

        cell: (row) =>
          row.from_branch_code ||
          row.from_branch?.branch_code ||
          row.from_branch_name ||
          row.from_branch?.branch_name ||
          row.from_branch?.name ||
          "—",
      },
      {
        key: "route",
        header: "",
        sortable: false,

        cell: () => <ArrowRight className="h-4 w-4 text-muted-foreground" />,
      },
      {
        key: "to_branch",
        header: "To Branch",
        sortKey: "to_branch__branch_name",
        sortType: "text",

        cell: (row) =>
          row.to_branch_code ||
          row.to_branch?.branch_code ||
          row.to_branch_name ||
          row.to_branch?.branch_name ||
          row.to_branch?.name ||
          "—",
      },
      {
        key: "items",
        header: "Items",
        sortable: false,
        align: "right",

        cell: (row) => row.item_count ?? row.items?.length ?? 0,
      },
      {
        key: "total_quantity",
        header: "Qty",
        sortable: false,
        align: "right",

        cell: (row) =>
          row.total_quantity ??
          (row.items || []).reduce(
            (sum, item) =>
              sum + Number(item.requested_quantity || item.quantity || 0),
            0,
          ),
      },
      {
        key: "transfer_value",
        header: "Stock Value",
        sortKey: "transfer_value",
        sortType: "number",
        align: "right",
        cell: (row) => <CurrencyText value={row.transfer_value || 0} />,
      },
      {
        key: "created_at",
        header: "Requested",
        sortKey: "created_at",
        sortType: "datetime",

        cell: (row) =>
          row.created_at ? <DateText value={row.created_at} /> : "—",
      },
      {
        key: "direction",
        header: "Flow",
        sortable: false,
        cell: (row) => {
          if (!branchId) return "—";
          const active = String(branchId);
          const fromId = String(row.from_branch_id ?? row.from_branch?.id ?? "");
          const toId = String(row.to_branch_id ?? row.to_branch?.id ?? "");
          if (active === fromId) {
            return (
              <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                Outgoing
              </span>
            );
          }
          if (active === toId) {
            return (
              <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                Incoming
              </span>
            );
          }
          return "Combined";
        },
      },
      {
        key: "status",
        header: "Status",
        sortKey: "status",
        sortType: "status",

        cell: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: "actions",
        header: "Actions",
        align: "right",
        sortable: false,

        cell: (row) => (
          <Button asChild size="sm" variant="outline">
            <Link to={`/transfers/${row.id}`}>View</Link>
          </Button>
        ),
      },
    ],
    [branchId],
  );

  return (
    <div
      data-stock-module="stock-transfers"
      className="stock-module-page stock-workspace w-full space-y-5 pb-10"
    >
      <section className="relative overflow-hidden rounded-[28px] border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] px-6 py-7 text-white shadow-xl sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/10 text-amber-300 shadow-inner backdrop-blur">
              <ArrowRightLeft className="h-6 w-6" />
            </div>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-300">
                  Inventory Logistics
                </span>
              </div>

              <h1
                className="mt-1 text-2xl font-extrabold tracking-tight !text-white sm:text-3xl"
                style={{
                  color: "#ffffff",
                  WebkitTextFillColor: "#ffffff",
                  textShadow: "0 2px 12px rgba(0,0,0,.28)",
                }}
              >
                Branch Transfers
              </h1>

              <p
                className="mt-2 max-w-2xl text-sm leading-6"
                style={{ color: "#f1f5f9" }}
              >
                Dispatch stock from the source branch and receive it only from the
                destination branch. The list follows the active branch.
              </p>

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-slate-100">
                <Warehouse className="h-4 w-4 text-emerald-300" />

                {branchId
                  ? `Global branch filter active`
                  : "All accessible branches"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
              className="border-amber-300 bg-amber-400 !text-slate-950 hover:bg-amber-300 hover:!text-slate-950 hover:text-slate-950"
            >
              <RefreshCcw
                className={`mr-2 h-4 w-4 ${
                  query.isFetching ? "animate-spin" : ""
                }`}
              />
              Refresh
            </Button>

            <Button
              asChild
              className="bg-amber-400 !text-slate-950 hover:bg-amber-300 hover:!text-slate-950 !bg-amber-400 !text-slate-950 hover:!bg-amber-300 hover:!text-slate-950"
            >
              <Link to="/transfers/new">
                <Plus className="mr-2 h-4 w-4" />
                New Transfer
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Total Transfers"
          value={summary.total}
          description="All transfers matching the active filter"
          icon={Boxes}
        />

        <MetricCard
          label="Open On This Page"
          value={summary.pending}
          description="Draft, requested, approved or in transit"
          icon={Clock3}
          tone="warning"
        />

        <MetricCard
          label="Completed On This Page"
          value={summary.completed}
          description="Received and completed transfers"
          icon={CheckCircle2}
          tone="success"
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-950/70">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-white/10 dark:bg-white/[0.025] md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold">Transfer Register</h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Search transfer number, route, branch or status.
            </p>
          </div>

          <div className="w-full md:max-w-sm">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder="Search transfers"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={rows}
          isLoading={query.isLoading}
          page={page}
          pageSize={pageSize}
          total={payload.count || 0}
          infiniteScroll hasMore={query.hasNextPage} onLoadMore={query.fetchNextPage} isLoadingMore={query.isFetchingNextPage} onPageSizeChange={setPageSize}
          emptyTitle="No stock transfers found"
          emptyDescription="Create a transfer to move inventory between branches."
        />
      </section>
    </div>
  );
}

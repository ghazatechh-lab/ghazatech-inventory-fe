import React from "react";
import { Link } from "react-router-dom";
import { Download, Eye, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import api, { unwrap, getApiErrorDetails } from "@/lib/api";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable, SearchInput, useListQuery } from "@/hooks/useListQuery";
import { Button } from "@/components/ui/button";
import { CurrencyText, DateText } from "@/components/common/CurrencyText";
import { StatusBadge } from "@/components/common/StatusBadge";
import { PageHeader, SourceBranchBadge } from "@/features/sales/SalesPageHeader";
import { SalesDocumentFlow } from "@/components/sales/SalesDocumentFlow";
import { MetricCard } from "@/components/sales/MetricCard";
import { useSalesBranchScope } from "@/features/sales/useSalesBranchScope";

export default function CustomerListPage() {
  const queryClient = useQueryClient();
  const [customerToDelete, setCustomerToDelete] = React.useState(null);
  const deleteCustomerMutation = useMutation({
    mutationFn: async (record) => api.delete(`/customers/${record.resource_key || record.id}/`),
    onSuccess: async () => {
      setCustomerToDelete(null);
      toast.success("Customer moved to recovery");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["customers"] }),
        queryClient.invalidateQueries({ queryKey: ["customers-summary"] }),
      ]);
    },
    onError: (error) => toast.error(getApiErrorDetails(error).title || "Unable to delete customer"),
  });

  const { branchId, listBranchParams: branchParams } = useSalesBranchScope();

  const { query, q, setQ, page, setPage, pageSize, setPageSize} = useListQuery(
    "customers",
    "/customers/",
    branchParams,
  );

  const { data: summaryResponse } = useQuery({
    queryKey: ["customers-summary", branchId],
    queryFn: async () =>
      unwrap(await api.get("/customers/summary/", { params: branchParams })),
    retry: false,
  });

  const summary = summaryResponse || {};
  const payload = query.data || { results: [], count: 0 };

  const exportRows = async () => {
    const response = await api.get("/customers/export/", {
      params: branchParams,
      responseType: "blob",
    });

    const url = window.URL.createObjectURL(new Blob([response.data]));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "customers.csv";
    anchor.click();
    window.URL.revokeObjectURL(url);
  };

  const columns = React.useMemo(
    () => [
      {
        key: "customer_name",
        header: "Customer",
        cell: (row) => (
          <Link
            to={`/customers/${row.resource_key || row.id}`}
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {row.customer_name || `Customer ${row.id}`}
          </Link>
        ),
      },
      {
        key: "phone",
        header: "Contact",
        cell: (row) => (
          <div>
            <p>{row.phone || "—"}</p>
            {row.email ? (
              <p className="mt-1 text-xs text-muted-foreground">{row.email}</p>
            ) : null}
          </div>
        ),
      },
      {
        key: "order_count",
        header: "Orders",
        cell: (row) => row.order_count ?? 0,
      },
      {
        key: "balance_due",
        header: "Balance Due",
        align: "right",
        cell: (row) => (
          <CurrencyText
            value={row.balance_due || 0}
            currency={row.currency || "AED"}
          />
        ),
      },
      {
        key: "last_order_date",
        header: "Last Order",
        cell: (row) =>
          row.last_order_date ? <DateText value={row.last_order_date} /> : "",
      },
      {
        key: "source_branch_code",
        header: "Branch",
        cell: (row) => <SourceBranchBadge row={row} />,
      },
      {
        key: "status",
        header: "Status",
        cell: (row) => (
          <StatusBadge
            status={row.status || (row.is_active ? "ACTIVE" : "INACTIVE")}
          />
        ),
      },
      {
        key: "actions",
        header: "Actions",
        align: "right",
        sortable: false,
        cell: (row) => (
          <div className="flex justify-end gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to={`/customers/${row.resource_key || row.id}`}>
                <Eye className="mr-2 h-4 w-4" />
                View
              </Link>
            </Button>

            <Button asChild size="sm" variant="outline">
              <Link to={`/customers/${row.id}/edit`}>
                <Pencil className="mr-2 h-4 w-4" />
                Edit
              </Link>
            </Button>
            <Button type="button" size="sm" variant="outline"
              className="text-red-600 hover:text-red-700"
              onClick={() => setCustomerToDelete(row)}>
              <Trash2 className="mr-2 h-4 w-4" />Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="customer-module-page customer-workspace w-full space-y-5 pb-10">
      <ConfirmDialog
        open={Boolean(customerToDelete)}
        onOpenChange={(open) => { if (!open && !deleteCustomerMutation.isPending) setCustomerToDelete(null); }}
        title="Delete customer?"
        description={`Move ${customerToDelete?.customer_name || "this customer"} to recovery? Linked transactions are preserved. You can cancel this action.`}
        confirmLabel={deleteCustomerMutation.isPending ? "Deleting..." : "Delete Customer"}
        destructive
        onConfirm={() => {
          if (customerToDelete && !deleteCustomerMutation.isPending) deleteCustomerMutation.mutate(customerToDelete);
        }}
      />

      <PageHeader
        showSourceFilter
        variant="hero"
        eyebrow="Sales & Customer Management"
        icon={Users}
        title="Customers"
        subtitle="Manage customer records, balances, contact details, sales history, and account activity from one place."
        className="w-full max-w-none"
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={exportRows}
              className="border-amber-300 bg-amber-400 font-bold !text-slate-950 hover:bg-amber-300 hover:!text-slate-950"
            >
              <Download className="mr-2 h-4 w-4 !text-slate-950" />
              <span className="!text-slate-950">Export</span>
            </Button>

            <Button
              asChild
              className="bg-amber-400 font-bold !text-slate-950 hover:bg-amber-300 hover:!text-slate-950"
            >
              <Link to="/customers/new" className="!text-slate-950">
                <Plus className="mr-2 h-4 w-4 !text-slate-950" />
                <span className="!text-slate-950">New Customer</span>
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total Customers"
          value={summary.total_customers || 0}
        />
        <MetricCard
          label="Active This Month"
          value={summary.active_this_month || 0}
        />
        <MetricCard
          label="Total Receivables"
          value={<CurrencyText value={summary.total_receivables || 0} />}
        />
        <MetricCard
          label="New Leads to Convert"
          value={summary.new_leads || 0}
        />
      </div>

      <SalesDocumentFlow />

      <section className="card-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold">Customers</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Customer records, balances, and contact details
            </p>
          </div>

          <div className="w-full md:max-w-sm">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder="Search customer, phone, email"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={payload.results || []}
          isLoading={query.isLoading}
          page={page}
          pageSize={pageSize}
          total={payload.count || 0}
          infiniteScroll hasMore={query.hasNextPage} onLoadMore={query.fetchNextPage} isLoadingMore={query.isFetchingNextPage} onPageSizeChange={setPageSize}
          emptyTitle="No customers found"
          emptyDescription="Create a customer to start managing sales, balances, and account activity."
        />
      </section>
    </div>
  );
}

import React from "react";
import { Link } from "react-router-dom";
import { FileBadge2, Plus, Users } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { useListQuery, DataTable, SearchInput } from "@/hooks/useListQuery";
import { BranchSourceFilter, usePhysicalBranchScope } from "@/components/common/PhysicalBranchScope";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ListingRowActions } from "@/components/common/ListingRowActions";

const normalizePayload = (value) => {
  if (Array.isArray(value)) {
    return { results: value, count: value.length };
  }

  if (Array.isArray(value?.results)) {
    return {
      results: value.results,
      count: Number(value.count ?? value.results.length),
    };
  }

  if (Array.isArray(value?.data)) {
    return {
      results: value.data,
      count: Number(value.count ?? value.data.length),
    };
  }

  if (Array.isArray(value?.data?.results)) {
    return {
      results: value.data.results,
      count: Number(
        value.data.count ?? value.count ?? value.data.results.length,
      ),
    };
  }

  if (Array.isArray(value?.data?.data?.results)) {
    return {
      results: value.data.data.results,
      count: Number(
        value.data.data.count ??
          value.data.count ??
          value.count ??
          value.data.data.results.length,
      ),
    };
  }

  return { results: [], count: 0 };
};

export default function EmployeeListPage() {
  const branchScope = usePhysicalBranchScope();
  const { branchId, listParams: branchParams, isCombined } = branchScope;

  const { query, q, setQ, pageSize, setPageSize } = useListQuery(
    "employees",
    "/hrms/employees/",
    branchParams,
  );

  // useListQuery includes the active branch and filters in its query key.
  // Changing either resets the infinite query to the first backend page.
  const data = React.useMemo(() => normalizePayload(query.data), [query.data]);
  const loadNextPage = React.useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetching) {
      query.fetchNextPage();
    }
  }, [query.hasNextPage, query.isFetchingNextPage, query.isFetching, query.fetchNextPage]);

  const columns = React.useMemo(() => {
    const baseColumns = [
      {
        key: "employee",
        header: "Employee",
        cell: (row) => (
          <Link to={`/hrms/employees/${row.id}`} className="flex min-w-0 items-center gap-3">
            {row.profile_image_url || row.profile_image ? (
              <img
                src={row.profile_image_url || row.profile_image}
                alt={row.full_name || "Employee"}
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/10"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-blue-300 ring-1 ring-blue-400/20">
                <Users className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-medium text-blue-500 hover:underline dark:text-blue-300">
                {row.full_name || "Unnamed employee"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {row.employee_code || "No employee code"}
              </p>
            </div>
          </Link>
        ),
      },
      {
        key: "department_name",
        header: "Department / Designation",
        cell: (row) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.department_name || "—"}</p>
            <p className="truncate text-xs text-muted-foreground">{row.designation_name || "—"}</p>
          </div>
        ),
      },
      ...(isCombined ? [{
        key: "branch_name",
        header: "Branch",
        cell: (row) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.source_branch_name || row.branch_name || row.source_branch_code || row.branch_code || "—"}</p>
            {(row.source_branch_code || row.branch_code) && (
              <p className="truncate text-xs text-muted-foreground">{row.source_branch_code || row.branch_code}</p>
            )}
          </div>
        ),
      }] : []),
      {
        key: "total_salary",
        header: "Current Salary",
        align: "right",
        cell: (row) => {
          // The employee API exposes total_salary = basic_salary + allowances.
          // Only fall back to those components when the total is unavailable.
          const total = row.total_salary != null && row.total_salary !== ""
            ? Number(row.total_salary)
            : row.basic_salary != null || row.allowances != null
              ? Number(row.basic_salary || 0) + Number(row.allowances || 0)
              : null;
          return (
            <div className="whitespace-nowrap text-right font-semibold tabular-nums">
              {total !== null && Number.isFinite(total)
                ? `⃃ ${total.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : "—"}
            </div>
          );
        },
      },
      {
        key: "employment_status",
        header: "Status",
        cell: (row) => <StatusBadge status={row.employment_status} />,
      },
      {
        key: "actions",
        header: "Actions",
        align: "right",
        cell: (row) => {
          const employeeKey = row.id;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button asChild size="icon" variant="ghost" title="Salary Certificate">
                <Link to={`/hrms/salary-certificates?employee=${encodeURIComponent(employeeKey)}`}>
                  <FileBadge2 className="h-4 w-4" />
                </Link>
              </Button>
              <ListingRowActions
                viewTo={`/hrms/employees/${employeeKey}`}
                editTo={`/hrms/employees/${employeeKey}/edit`}
                deleteUrl={`/hrms/employees/${employeeKey}/`}
                queryKey="employees"
                itemLabel={row.full_name}
              />
            </div>
          );
        },
      },
    ];
    return baseColumns;
  }, [isCombined]);


  return (
    <div className="hrms-module-page hrms-workspace w-full space-y-5 pb-10">
      <PageHeader
        variant="hero"
        title="Employees"
        subtitle={
          isCombined
            ? "Combined employee directory across all active physical branches"
            : "Employees assigned to the selected branch"
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              asChild
              className="bg-amber-400 !text-slate-950 hover:bg-amber-300 hover:!text-slate-950"
            >
              <Link to="/hrms/employees/new">
                <Plus className="mr-2 h-4 w-4" />
                New Employee
              </Link>
            </Button>
          </div>
        }
      />

      {!isCombined && (
        <div className="rounded-xl border border-blue-400/20 bg-blue-500/10 px-4 py-3 text-sm text-blue-700 dark:text-blue-200">
          Showing employees for the selected branch only.
        </div>
      )}

      <BranchSourceFilter scope={branchScope} />

      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Search name, code, passport or Emirates ID"
      />

      <DataTable
        columns={columns}
        data={data.results}
        isLoading={query.isPending && data.results.length === 0}
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
        total={data.count}
        infiniteScroll
        hasMore={Boolean(query.hasNextPage)}
        isLoadingMore={query.isFetchingNextPage}
        onLoadMore={loadNextPage}
        error={query.isError ? query.error : null}
        onRetry={() => query.refetch()}
        emptyTitle={
          isCombined
            ? "No employees found"
            : "No employees found in this branch"
        }
        emptyDescription={
          isCombined
            ? "No employees match the selected source branch."
            : "Switch branches or add an employee to this branch."
        }
      />
    </div>
  );
}


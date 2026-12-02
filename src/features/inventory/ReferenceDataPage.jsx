import { StatusBadge } from "@/components/common/StatusBadge";
import React from "react";
import { useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Edit3,
  FolderTree,
  Layers3,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import api from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { useListQuery, DataTable, SearchInput } from "@/hooks/useListQuery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { getNavigationItemByPath } from "@/config/moduleNavigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const emptyForm = {
  name: "",
  image: null,
  is_active: true,
};

const formatDate = (value) => {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-AE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
};

export default function ReferenceDataPage({
  title,
  subtitle,
  singular,
  endpoint,
  queryKey,
  testIdPrefix,
}) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigationMatch = React.useMemo(
    () => getNavigationItemByPath(location.pathname),
    [location.pathname],
  );
  const HeaderIcon = navigationMatch?.item?.icon || FolderTree;
  const { user } = useAuth();
  const resource = endpoint.includes("brands") ? "brands" : "categories";
  const canCreate = hasPermission(user, `inventory.${resource}.create`);
  const canEdit = hasPermission(user, `inventory.${resource}.edit`);
  const canDelete = hasPermission(user, `inventory.${resource}.delete`);
  const canManage = canEdit || canDelete;
  const { branchId: selectedHeaderBranch } = useActiveBranchFilter();
  const { data: availableBranches = [] } = useQuery({
    queryKey: ["inventory", "physical-branch-create-options"],
    queryFn: async () => {
      const response = await api.get("/branches/", { params: { page_size: 500, is_active: true } });
      const value = response?.data?.data ?? response?.data;
      return Array.isArray(value) ? value : (value?.results || []);
    },
  });
  const physicalBranches = React.useMemo(() => availableBranches.filter(
    (branch) => ["VAT", "NON_VAT"].includes(String(branch.tax_mode || "").toUpperCase())
  ), [availableBranches]);
  const isConsolidated = !physicalBranches.some(
    (branch) => String(branch.id) === String(selectedHeaderBranch || "")
  );
  const [targetBranch, setTargetBranch] = React.useState("");
  const [branchError, setBranchError] = React.useState("");

  // The catalog API prioritizes ?branch= over X-Branch-ID. Always send the
  // actual selection, including the master branch for aggregated read-only lists.
  const masterBranchId = availableBranches.find((b) => b.branch_code === "CONSOLIDATED")?.id;
  const catalogBranchId = selectedHeaderBranch ?? masterBranchId;
  const catalogParams = React.useMemo(
    () => ({ branch: catalogBranchId ?? undefined }),
    [catalogBranchId],
  );
  const { query, page, setPage, q, setQ } = useListQuery(queryKey, endpoint, catalogParams);

  const data = query.data || {
    results: [],
    count: 0,
  };

  const rows = data.results || [];
  // Consolidated catalog rows carry their physical source branch.
  const showSourceBranch = rows.some((item) => item.source_branch_id != null || item.source_branch_name);
  const activeCount = rows.filter((item) => item.is_active !== false).length;
  const inactiveCount = rows.filter((item) => item.is_active === false).length;

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState(null);
  const [deleteItem, setDeleteItem] = React.useState(null);
  const [form, setForm] = React.useState(emptyForm);
  const [fieldError, setFieldError] = React.useState("");
  const [imagePreview, setImagePreview] = React.useState(null);

  const openCreate = () => {
    setEditingItem(null);
    setTargetBranch(isConsolidated ? "" : String(selectedHeaderBranch || ""));
    setBranchError("");
    setForm(emptyForm);
    setImagePreview(null);
    setFieldError("");
    setFormOpen(true);
  };

  const openEdit = React.useCallback((item) => {
    setEditingItem(item);
    setTargetBranch(String(item.source_branch_id || selectedHeaderBranch || ""));
    setBranchError("");
    setForm({
      name: item.name || "",
      image: null,
      is_active: item.is_active !== false,
    });
    setImagePreview(item.image_url || item.image || null);
    setFieldError("");
    setFormOpen(true);
  }, [selectedHeaderBranch]);

  const saveMutation = useMutation({
    mutationFn: ({ payload, branch }) => {
      const formData = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        if (value !== null && value !== undefined) formData.append(key, value);
      });
      const config = {
        params: { branch, ...(editingItem?.source_branch_id ? { source_branch_id: branch } : {}) },
        headers: { "X-Branch-ID": String(branch) },
      };
      return editingItem?.id
        ? api.patch(`${endpoint}${editingItem.id}/`, formData, config)
        : api.post(endpoint, formData, config);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [queryKey] });

      toast.success(
        `${singular} ${editingItem ? "updated" : "created"} successfully.`,
      );

      setFormOpen(false);
      setEditingItem(null);
      setForm(emptyForm);
    },

    onError: (error) => {
      const body = error?.response?.data?.data || error?.response?.data || {};
      const message = body?.name?.[0] || body?.name;

      if (message) setFieldError(String(message));

      if (!error?.__apiErrorShown) {
        toast.error(`Unable to save ${singular.toLowerCase()}.`);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (item) => {
      const branch = item.source_branch_id || selectedHeaderBranch;
      return api.delete(`${endpoint}${item.id}/`, {
        params: { branch, source_branch_id: branch },
        headers: { "X-Branch-ID": String(branch) },
      });
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [queryKey] });
      toast.success(`${singular} deleted successfully.`);
      setDeleteItem(null);
    },

    onError: (error) => {
      if (!error?.__apiErrorShown) {
        toast.error(`Unable to delete ${singular.toLowerCase()}.`);
      }
    },
  });

  const submit = (event) => {
    event.preventDefault();

    const name = form.name.trim();

    if (!name) {
      setFieldError(`${singular} name is required.`);
      return;
    }

    const branch = editingItem?.source_branch_id || targetBranch;
    if (!physicalBranches.some((item) => String(item.id) === String(branch))) {
      setBranchError("Select a physical branch before saving.");
      return;
    }
    setFieldError("");
    setBranchError("");
    saveMutation.mutate({
      payload: { name, is_active: Boolean(form.is_active), branch: Number(branch), image: form.image },
      branch: Number(branch),
    });
  };

  const columns = React.useMemo(
    () => [
      {
        key: "name",
        header: `${singular} name`,
        sortKey: "name",
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-300">
              <img
                src={row.image_url || row.image || (singular === "Brand" ? "/images/default-brand.svg" : "/images/default-category.svg")}
                alt=""
                className="h-full w-full rounded-xl object-cover"
                onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = singular === "Brand" ? "/images/default-brand.svg" : "/images/default-category.svg"; }}
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {row.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Inventory {singular.toLowerCase()}
              </p>
            </div>
          </div>
        ),
      },
      ...(showSourceBranch
        ? [{
            key: "source_branch_name",
            header: "Branch",
            sortable: false,
            cell: (row) => (
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {row.source_branch_name || (row.source_branch_id != null ? `Branch ${row.source_branch_id}` : "—")}
              </span>
            ),
          }]
        : []),
      {
        key: "is_active",
        header: "Status",
        sortKey: "is_active",
        sortType: "active",
        cell: (row) => (
          <StatusBadge status={row.is_active ? "ACTIVE" : "INACTIVE"} />
        ),
      },
      {
        key: "created_at",
        header: "Created on",
        sortKey: "created_at",
        sortType: "datetime",
        cell: (row) => (
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {formatDate(row.created_at)}
          </span>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        sortable: false,
        align: "right",
        cell: (row) =>
          canManage ? (
            <div className="flex justify-end gap-2">
              {canEdit && <Button
                size="sm"
                variant="outline"
                onClick={() => openEdit(row)}
                className="h-9 rounded-lg border-slate-200 bg-white px-3 font-semibold text-slate-700 shadow-sm hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-blue-400/30 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
              >
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>}

              {canDelete && <Button
                size="sm"
                variant="outline"
                onClick={() => setDeleteItem(row)}
                className="h-9 rounded-lg border-red-200 bg-white px-3 font-semibold text-red-600 shadow-sm hover:border-red-300 hover:bg-red-50 dark:border-red-400/20 dark:bg-white/5 dark:text-red-300 dark:hover:bg-red-500/10"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete
              </Button>}
            </div>
          ) : (
            <span className="text-xs font-medium text-slate-400">
              View only
            </span>
          ),
      },
    ],
    [canManage, canEdit, canDelete, singular, showSourceBranch, openEdit],
  );

  return (
    <div className="space-y-6 pb-8">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] p-6 text-white shadow-xl sm:p-7">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-1/3 h-36 w-36 rounded-full bg-amber-300/10 blur-3xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/10 text-amber-300 shadow-inner backdrop-blur">
              <HeaderIcon className="h-6 w-6" />
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-300">
                  Inventory setup
                </span>
              </div>

              <h1
                className="text-2xl font-extrabold tracking-tight !text-white sm:text-3xl"
                style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
              >
                {title}
              </h1>
              <p
                className="mt-2 max-w-2xl text-sm leading-6 !text-slate-100"
                style={{ color: "#f1f5f9" }}
              >
                {subtitle}
              </p>
            </div>
          </div>

          {canCreate && (
            <Button
              onClick={openCreate}
              className="h-11 rounded-xl bg-amber-400 px-5 font-bold text-slate-950 shadow-lg hover:bg-amber-300"
              data-testid={`${testIdPrefix}-add-btn`}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add {singular}
            </Button>
          )}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-950/60">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Total {title}
              </p>
              <p className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                {data.count || 0}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
              <Layers3 className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-950/60">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Active on page
              </p>
              <p className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                {activeCount}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-950/60">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Inactive on page
              </p>
              <p className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                {inactiveCount}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300">
              <Archive className="h-5 w-5" />
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-950/60">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {title} directory
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Search, review and manage inventory {title.toLowerCase()}.
            </p>
          </div>

          <div className="w-full sm:max-w-sm">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={`Search ${title.toLowerCase()}...`}
            />
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <DataTable
            columns={columns}
            data={rows}
            isLoading={query.isLoading}
            page={page}
            total={data.count || 0}
            pageSize={12}
            infiniteScroll hasMore={query.hasNextPage} onLoadMore={query.fetchNextPage} isLoadingMore={query.isFetchingNextPage}
            emptyTitle={`No ${title.toLowerCase()} found`}
            emptyDescription={`Create your first ${singular.toLowerCase()} to organize products.`}
            testId={`${testIdPrefix}-table`}
          />
        </div>
      </section>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="overflow-hidden rounded-2xl border-slate-200 bg-white p-0 shadow-2xl dark:border-white/10 dark:bg-slate-950 sm:max-w-lg">
          <DialogHeader className="border-b border-slate-200 bg-slate-50/80 px-6 py-5 text-left dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-500/20">
                {editingItem ? (
                  <Edit3 className="h-5 w-5" />
                ) : (
                  <Plus className="h-5 w-5" />
                )}
              </div>
              <div>
                <DialogTitle className="text-lg font-extrabold text-slate-950 dark:text-white">
                  {editingItem ? `Edit ${singular}` : `Add ${singular}`}
                </DialogTitle>
                <DialogDescription className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {editingItem
                    ? `Update the ${singular.toLowerCase()} information and availability.`
                    : `Create a new ${singular.toLowerCase()} for inventory organization.`}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={submit}>
            <div className="space-y-5 px-6 py-6">
              {isConsolidated && (
                <div>
                  <Label className="text-sm font-bold">Physical branch *</Label>
                  <select
                    className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    value={targetBranch}
                    onChange={(event) => { setTargetBranch(event.target.value); setBranchError(""); }}
                    disabled={Boolean(editingItem?.source_branch_id)}
                    required
                  >
                    <option value="">Select a physical branch</option>
                    {physicalBranches.map((branch) => (
                      <option key={branch.id} value={String(branch.id)}>{branch.branch_name} ({branch.tax_mode})</option>
                    ))}
                  </select>
                  {branchError && <p className="mt-2 text-xs text-red-600">{branchError}</p>}
                </div>
              )}
              <div>
                <Label className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {singular} name
                  <span className="ml-1 text-red-500">*</span>
                </Label>

                <Input
                  autoFocus
                  className="mt-2 h-11 rounded-xl border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white"
                  value={form.name}
                  placeholder={`Enter ${singular.toLowerCase()} name`}
                  onChange={(event) => {
                    setForm({ ...form, name: event.target.value });
                    setFieldError("");
                  }}
                />

                {fieldError && (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" />
                    {fieldError}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-bold text-slate-700 dark:text-slate-200">{singular} image (optional)</Label>
                <div className="flex items-center gap-4 rounded-xl border border-dashed border-slate-300 p-3 dark:border-white/20">
                  <img
                    src={imagePreview || (singular === "Brand" ? "/images/default-brand.svg" : "/images/default-category.svg")}
                    alt={`${singular} preview`}
                    className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <Input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
                      aria-label={`${singular} image`}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) { toast.error("Image must be 5 MB or smaller."); event.target.value = ""; return; }
                        setForm((previous) => ({ ...previous, image: file }));
                        const reader = new FileReader();
                        reader.onload = () => setImagePreview(String(reader.result));
                        reader.readAsDataURL(file);
                      }}
                    />
                    <p className="mt-1 text-xs text-slate-500">JPG, PNG, WebP or GIF · up to 5 MB. Without an image, a default illustration is shown.</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="pr-4">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Active status
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Active {title.toLowerCase()} will be available in product
                    forms.
                  </p>
                </div>

                <Switch
                  checked={form.is_active}
                  onCheckedChange={(value) =>
                    setForm({ ...form, is_active: value })
                  }
                />
              </div>
            </div>

            <DialogFooter className="border-t border-slate-200 bg-slate-50/70 px-6 py-4 dark:border-white/10 dark:bg-white/[0.025]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                className="h-10 rounded-xl border-slate-300 bg-white px-4 font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="h-10 rounded-xl bg-blue-600 px-5 font-bold text-white hover:bg-blue-700"
              >
                {saveMutation.isPending
                  ? "Saving..."
                  : editingItem
                    ? `Update ${singular}`
                    : `Create ${singular}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteItem)}
        onOpenChange={(open) => {
          if (!open) setDeleteItem(null);
        }}
      >
        <DialogContent className="overflow-hidden rounded-2xl border-slate-200 bg-white p-0 shadow-2xl dark:border-white/10 dark:bg-slate-950 sm:max-w-md">
          <DialogHeader className="border-b border-red-100 bg-red-50 px-6 py-5 text-left dark:border-red-400/10 dark:bg-red-500/[0.06]">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-extrabold text-slate-950 dark:text-white">
                  Delete {singular}
                </DialogTitle>
                <DialogDescription className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  This action cannot be undone.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="px-6 py-6">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              Are you sure you want to delete
              <strong className="mx-1 font-extrabold text-slate-950 dark:text-white">
                {deleteItem?.name}
              </strong>
              ? Products using this {singular.toLowerCase()} may be affected.
            </p>
          </div>

          <DialogFooter className="border-t border-slate-200 bg-slate-50/70 px-6 py-4 dark:border-white/10 dark:bg-white/[0.025]">
            <Button
              variant="outline"
              onClick={() => setDeleteItem(null)}
              className="h-10 rounded-xl border-slate-300 bg-white px-4 font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
            >
              Cancel
            </Button>

            <Button
              variant="destructive"
              onClick={() => deleteMutation.mutate(deleteItem)}
              disabled={deleteMutation.isPending}
              className="h-10 rounded-xl px-5 font-bold"
            >
              {deleteMutation.isPending ? "Deleting..." : `Delete ${singular}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


import React, { useMemo, useState } from "react";
import "./product-directory.css";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode as BarcodeIcon,
  Boxes,
  Download,
  Eye,
  FilterX,
  Layers3,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  Upload,
  Tags,
  Trash2,
} from "lucide-react";

import api, { getApiErrorMessage, unwrap } from "@/lib/api";
import { useDebouncedValue } from "@/hooks/useDebounce";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import { DataTable } from "@/components/common/DataTable";
import { SearchInput } from "@/components/common/SearchInput";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const getResults = (response) => {
  const data = unwrap(response);

  if (Array.isArray(data)) {
    return data;
  }

  return data?.results || [];
};

const getProductImage = (product) => {
  const image = product?.product_image_url || product?.product_image;
  if (!image) return null;
  if (/^(https?:|data:|blob:)/i.test(image)) return image;
  const apiBase = api.defaults.baseURL || window.location.origin;
  const origin = new URL(apiBase, window.location.origin).origin;
  return new URL(image.startsWith("/") ? image : `/${image}`, origin).href;
};

const getProductDetailUrl = (product, isAllBranches) => {
  const branchId = product?.source_branch_id || product?.branch_id || product?.branch;
  const base = `/inventory/products/${product.id}`;
  // Always carry source branch: numeric product IDs overlap across tenants.
  return branchId ? `${base}?branch=${encodeURIComponent(branchId)}` : base;
};

const getAvailableQuantity = (product) => {
  // The backend calculates this value from ProductStock rows belonging to
  // the currently selected branch. It is the authoritative branch quantity.
  const branchTotal = Number(product?.total_available_qty);

  if (Number.isFinite(branchTotal)) {
    return Math.max(0, branchTotal);
  }

  // Compatibility fallback for older API responses that do not yet include
  // total_available_qty.
  const variants = Array.isArray(product?.variants) ? product.variants : [];

  if (variants.length) {
    return variants.reduce((total, variant) => {
      const quantity = Number(variant?.available_qty ?? 0);
      return total + (Number.isFinite(quantity) ? Math.max(0, quantity) : 0);
    }, 0);
  }

  const fallback = Number(product?.available_qty ?? 0);
  return Number.isFinite(fallback) ? Math.max(0, fallback) : 0;
};

const getRelatedName = (value, fallback) => {
  if (value && typeof value === "object") {
    return value.name || fallback || "—";
  }

  return fallback || value || "—";
};

// Present one option per visible catalogue name. Branch-specific IDs are not
// interchangeable in Consolidated, so name choices use a separate API filter.
const uniqueCatalogueOptions = (items) => {
  const names = new Map();
  for (const item of items || []) {
    const name = String(item?.name || "").trim();
    if (!name) continue;
    const key = name.replace(/\s+/g, " ").toLocaleLowerCase();
    if (!names.has(key)) names.set(key, name);
  }
  return Array.from(names.values())
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((name) => ({ name, value: `name:${name}` }));
};

export default function ProductListPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [importing, setImporting] = useState(false);
  const [showImportGuide, setShowImportGuide] = useState(false);
  const [importBranchId, setImportBranchId] = useState("");
  const importInputRef = React.useRef(null);
  const { branchId, isAllBranches } = useActiveBranchFilter();
  const importBranchesQuery = useQuery({
    queryKey: ["branches", "product-import-physical"],
    queryFn: async () => getResults(await api.get("/branches/", { params: { page_size: 500 } })),
    enabled: showImportGuide,
  });
  const physicalImportBranches = useMemo(
    () => (importBranchesQuery.data || []).filter((item) =>
      item.is_active !== false && ["VAT", "NON_VAT"].includes(String(item.tax_mode || "").toUpperCase()),
    ),
    [importBranchesQuery.data],
  );
  React.useEffect(() => {
    if (!showImportGuide) return;
    setImportBranchId((current) => {
      if (physicalImportBranches.some((item) => String(item.id) === String(current))) return current;
      const preferred = physicalImportBranches.find((item) => String(item.id) === String(branchId));
      return String(preferred?.id || (physicalImportBranches.length === 1 ? physicalImportBranches[0].id : ""));
    });
  }, [branchId, physicalImportBranches, showImportGuide]);

  const page = 1;
  const pageSize = [12, 20, 50, 100].includes(Number(searchParams.get("page_size")))
    ? Number(searchParams.get("page_size")) : 12;
  const search = searchParams.get("search") || "";
  const brand = searchParams.get("brand") || "";
  const category = searchParams.get("category") || "";
  const rawStatus = searchParams.get("status");
  const status = ["active", "inactive"].includes(rawStatus) ? rawStatus : "";
  const debouncedSearch = useDebouncedValue(search, 350);
  const catalogueFilterParams = {
    is_active: status === "active" ? "true" : status === "inactive" ? "false" : undefined,
    brand: brand && !brand.startsWith("name:") ? brand : undefined,
    category: category && !category.startsWith("name:") ? category : undefined,
    brand_name: brand.startsWith("name:") ? brand.slice(5) : undefined,
    category_name: category.startsWith("name:") ? category.slice(5) : undefined,
  };

  // React Router URL updates do not queue like React state. Keep the
  // latest requested filters in a ref so a fast second dropdown change
  // cannot replace the first one before the next render.
  const filterParamsRef = React.useRef(searchParams);
  React.useEffect(() => {
    filterParamsRef.current = searchParams;
  }, [searchParams]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(filterParamsRef.current);
    if (value) next.set(key, String(value));
    else next.delete(key);
    if (key !== "page") next.set("page", "1");
    filterParamsRef.current = next;
    setSearchParams(next);
  };

  const brandsQuery = useQuery({
    queryKey: ["brands", "product-filter", isAllBranches ? "consolidated" : branchId],
    queryFn: async () =>
      getResults(
        await api.get("/brands/", {
          params: {
            page_size: 1000,
            is_active: true,
          },
        }),
      ),
  });

  const categoriesQuery = useQuery({
    queryKey: ["categories", "product-filter", isAllBranches ? "consolidated" : branchId],
    queryFn: async () =>
      getResults(
        await api.get("/categories/", {
          params: {
            page_size: 1000,
            is_active: true,
          },
        }),
      ),
  });

  const brandOptions = useMemo(
    () => uniqueCatalogueOptions(brandsQuery.data),
    [brandsQuery.data],
  );
  const categoryOptions = useMemo(
    () => uniqueCatalogueOptions(categoriesQuery.data),
    [categoriesQuery.data],
  );

  const productsQuery = useInfiniteQuery({
    queryKey: ["products", isAllBranches ? "all-branches" : branchId, pageSize, debouncedSearch, brand, category, status],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => unwrap(
      await api.get("/products/", {
        params: {
          page: pageParam,
          page_size: pageSize,
          search: debouncedSearch || undefined,
          ...catalogueFilterParams,
          branch: branchId || undefined,
        },
      }),
    ),
    getNextPageParam: (lastPage, pages) => {
      const results = Array.isArray(lastPage) ? lastPage : lastPage?.results || [];
      if (!results.length) return undefined;
      if (lastPage?.next) return pages.length + 1;
      const loaded = pages.reduce((count, chunk) => count + (Array.isArray(chunk) ? chunk : chunk?.results || []).length, 0);
      return Number(lastPage?.count) > loaded ? pages.length + 1 : undefined;
    },
  });

  const allBranchStockQuery = useQuery({
    queryKey: [
      "product-list-all-branch-stock",
      debouncedSearch,
      brand,
      category,
      status,
    ],
    enabled: false,
    queryFn: async () =>
      unwrap(
        await api.get("/inventory/stock/", {
          params: {
            page_size: 5000,
            search: debouncedSearch || undefined,
            ...catalogueFilterParams,
          },
        }),
      ),
    staleTime: 0,
    refetchOnMount: "always",
  });

  // The API combines physical tenant products and carries a stable
  // resource_key (branch ID + product ID). Never reconstruct products from
  // stock rows: that hides zero-stock products and merges colliding IDs.
  const productData = useMemo(() => {
    const pages = productsQuery.data?.pages || [];
    const results = pages.flatMap((item) => Array.isArray(item) ? item : item?.results || []);
    // Product IDs are tenant-local, so use a branch-qualified React row key.
    const keyedResults = results.map((product) => ({
      ...product,
      product_row_key: product.resource_key || `${product.source_branch_id || product.branch_id || product.branch || branchId || "unknown"}:${product.id}`,
    }));
    return { results: keyedResults, count: pages[0]?.count ?? results.length };
  }, [productsQuery.data, branchId]);

  const productSummary = useMemo(() => {
    const rows = productData.results || [];
    return {
      visible: rows.length,
      active: rows.filter((item) => item.is_active !== false).length,
      stock: rows.reduce(
        (total, item) => total + getAvailableQuantity(item),
        0,
      ),
      filtered: Boolean(search || brand || category || status),
    };
  }, [productData.results, search, brand, category, status]);

  const exportProducts = async () => {
    try {
      const response = await api.get("/products/export/", {
        params: {
          branch: branchId || undefined,
          search: debouncedSearch || undefined,
          ...catalogueFilterParams,
        },
        responseType: "blob",
      });

      const blob = response.data instanceof Blob ? response.data : response;
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "products_export.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Product data exported successfully.");
    } catch (error) {
      if (!error?.__apiErrorShown) {
        toast.error(
          getApiErrorMessage(error, "Unable to export product data."),
        );
      }
    }
  };

  const importProducts = async (file) => {
    if (!file) return;

    if (!importBranchId || !physicalImportBranches.some((b) => String(b.id) === String(importBranchId))) {
      toast.error("Select a physical VAT or NON-VAT branch in the import dialog.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("branch", String(importBranchId));

    setImporting(true);

    try {
      const response = await api.post("/products/import/", formData, {
        params: { branch: importBranchId },
        headers: { "X-Branch-ID": String(importBranchId) },
        skipGlobalErrorToast: true,
      });

      const result = unwrap(response);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-overview"] }),
        queryClient.invalidateQueries({ queryKey: ["low-stock"] }),
      ]);

      toast.success(
        `${result?.created_count || 0} product(s) imported successfully.`,
      );
      setShowImportGuide(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to import product data."));
    } finally {
      setImporting(false);

      if (importInputRef.current) {
        importInputRef.current.value = "";
      }
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (product) => api.delete(`/products/${product.id}/`, {
      params: { branch: product.source_branch_id || product.branch_id || product.branch },
    }),
    onSuccess: () => {
      toast.success("Product deleted successfully.");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["stock-overview"] });
      queryClient.invalidateQueries({ queryKey: ["low-stock"] });
      setDeleteTarget(null);
    },
    onError: (error) => {
      if (!error?.__apiErrorShown) {
        toast.error(getApiErrorMessage(error, "Unable to delete product."));
      }
    },
  });

  const columns = [
    {
      key: "product",
      header: "Product",
      className: "product-directory-name-column",
      sortValue: (product) => product.product_name,
      cell: (product) => {
        const image = getProductImage(product);

        return (
          <div className="group flex min-w-0 items-center gap-2.5">
            {image ? (
              <img
                src={image}
                alt={product.product_name || "Product"}
                className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-slate-200 transition group-hover:scale-[1.03] dark:ring-white/10"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 ring-1 ring-slate-200 dark:bg-white/[0.04] dark:ring-white/10">
                <Package className="h-4 w-4 text-slate-500" />
              </div>
            )}

            <div className="min-w-0">
              <Link
                to={getProductDetailUrl(product, isAllBranches)}
                className="block whitespace-normal break-words font-semibold leading-snug text-slate-900 transition hover:text-blue-600 hover:underline focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-white dark:hover:text-blue-400"
                title={`View ${product.product_name}`}
              >
                {product.product_name}
              </Link>

              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 break-all">
                SKU: {product.sku || "—"}
              </div>
              {product.barcode && product.barcode !== product.sku && (
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 break-all">
                  <BarcodeIcon className="h-3 w-3 shrink-0" />{product.barcode}
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "brand",
      header: "Brand",
      align: "left",
      sortValue: (product) => getRelatedName(product.brand, product.brand_name),
      cell: (product) => getRelatedName(product.brand, product.brand_name),
    },
    {
      key: "category",
      header: "Category",
      align: "left",
      sortValue: (product) => getRelatedName(product.category, product.category_name),
      cell: (product) =>
        getRelatedName(product.category, product.category_name),
    },
    {
      key: "branch",
      header: "Branch",
      sortValue: (product) => product.branch_code || product.branch_name,
      cell: (product) => product.branch_code || product.branch_name || "—",
    },
    {
      key: "condition",
      header: "Condition",
      cell: (product) => (
        <span className={
          /* product-condition-colors */
          "inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold " +
          (({
            NEW: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300",
            USED: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300",
            REFURBISHED: "border-slate-300 bg-slate-100 text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200",
          })[String(product.condition || "").trim().toUpperCase()] || "border-slate-300 bg-slate-100 text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200")
        }>
          {({ NEW: "New", USED: "Used", REFURBISHED: "Refurbished" })[product.condition] || product.condition || "—"}
        </span>
      ),
    },
    {
      key: "available_qty",
      header: "Available Qty",
      align: "right",
      sortType: "quantity",
      sortValue: getAvailableQuantity,
      cell: (product) => (
        <div className="text-right">
          <span className={`font-numeric font-semibold ${getAvailableQuantity(product) > 0 ? "text-slate-900 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>
            {getAvailableQuantity(product)}
          </span>

          {isAllBranches && Number(product.stock_row_count || 0) > 1 && (
            <p className="mt-0.5 text-[10px] text-slate-500">
              Total across attributes
            </p>
          )}
        </div>
      ),
    },
    {
      key: "rack_location",
      header: "Rack",
      sortValue: (product) => product.rack_code || product.rack_name,
      cell: (product) => (
        <span className="font-numeric text-xs font-semibold text-slate-700 dark:text-slate-200">
          {product.rack_code || product.rack_name || "—"}
        </span>
      ),
    },
    {
      key: "is_active",
      header: "Status",
      align: "center",
      sortType: "boolean",
      cell: (product) => (
        <span className="product-directory-status inline-flex min-w-[88px] justify-center whitespace-nowrap">
          <StatusBadge
            status={product.is_active === true ? "ACTIVE" : product.is_active === false ? "INACTIVE" : "UNKNOWN"}
            label={product.is_active === true ? "Active" : product.is_active === false ? "Inactive" : "Unknown"}
            className="min-w-[76px] justify-center"
          />
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (product) => (
        <div className="product-directory-actions flex justify-end gap-1">
          <>
          <Button
            asChild
            type="button"
            variant="ghost"
            size="icon"
            title="View product"
            aria-label="View product"
          >
            <Link to={getProductDetailUrl(product, isAllBranches)}>
              <Eye className="h-4 w-4" />
            </Link>
          </Button>

          <Button
            asChild
            type="button"
            variant="ghost"
            size="icon"
            title="Edit product"
            aria-label="Edit product"
          >
            <Link to={`${getProductDetailUrl(product, isAllBranches).split("?")[0]}/edit?branch=${encodeURIComponent(product.source_branch_id || product.branch_id || product.branch)}`}>
              <Pencil className="h-4 w-4" />
            </Link>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Delete product"
            aria-label="Delete product"
            className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
            onClick={() => setDeleteTarget(product)}
            disabled={deleteMutation.isPending}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          </>
        </div>
      ),
    },
  ];

  return (
    <div className="w-full space-y-6 pb-10">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] text-white shadow-xl">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.12),transparent_34%),radial-gradient(circle_at_bottom_left,rgba(14,165,233,0.08),transparent_30%)]" />
        <div className="relative flex flex-col gap-6 px-6 py-6 xl:flex-row xl:items-center xl:justify-between lg:px-8">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/10 text-amber-300 shadow-inner backdrop-blur">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-300">
                  Inventory catalogue
                </span>
              </div>
              <h1
                className="mt-1 text-2xl font-extrabold tracking-tight !text-white sm:text-3xl"
                style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
              >
                Products
              </h1>
              <p
                className="mt-2 max-w-2xl text-sm leading-6 !text-slate-100"
                style={{ color: "#f1f5f9" }}
              >
                Manage laptop spare parts, branch availability, rack
                assignments, pricing and product status from one place.
              </p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap xl:ml-auto xl:shrink-0">
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(event) =>
                importProducts(event.target.files?.[0] || null)
              }
            />

            <Button
              type="button"
              variant="outline"
              disabled={importing}
              onClick={() => setShowImportGuide(true)}
              className="inline-flex h-12 min-w-[130px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border-white/30 bg-white/10 px-5 font-semibold text-white hover:bg-white/20 hover:text-white"
              title="Import products into a selected physical branch"
            >
              <Upload className="mr-2 h-4 w-4" />
              {importing ? "Importing..." : "Import"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={exportProducts}
              className="inline-flex h-12 min-w-[130px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border-white/30 bg-white/10 px-5 font-semibold text-white hover:bg-white/20 hover:text-white"
            >
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>

            <Button
              asChild
              className="inline-flex h-12 min-w-[176px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-amber-400 px-5 font-bold text-slate-950 shadow-lg hover:bg-amber-300"
              data-testid="new-product-btn"
            >
              <Link className="inline-flex items-center justify-center whitespace-nowrap" to="/inventory/products/new">
                <Plus className="mr-2 h-4 w-4" />
                Add product
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {showImportGuide && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3 sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !importing) setShowImportGuide(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-import-heading"
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 id="product-import-heading" className="text-lg font-semibold">Import products from Excel</h2>
                <p className="mt-1 text-sm text-muted-foreground">Follow the template to add products to the selected physical branch.</p>
              </div>
              <button type="button" aria-label="Close import guide" disabled={importing} onClick={() => setShowImportGuide(false)} className="rounded-lg px-2 py-1.5 text-xl leading-none hover:bg-muted">×</button>
            </div>
            <div className="space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100">
                <label htmlFor="product-import-branch" className="mb-2 block font-semibold">Import into physical branch</label>
                <select
                  id="product-import-branch"
                  value={importBranchId}
                  onChange={(event) => setImportBranchId(event.target.value)}
                  disabled={importing || importBranchesQuery.isLoading}
                  className="h-11 w-full rounded-lg border border-blue-200 bg-white px-3 text-slate-900 dark:border-blue-500/30 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Select a VAT or NON-VAT branch</option>
                  {physicalImportBranches.map((item) => (
                    <option key={item.id} value={item.id}>{item.branch_name} ({item.branch_code})</option>
                  ))}
                </select>
                {importBranchesQuery.isError && <p className="mt-2">Unable to load branches. Please reopen the dialog.</p>}
                <p className="mt-2">Products and stock will be imported into this branch only.</p>
              </div>
              <ol className="list-decimal space-y-3 pl-5 text-sm leading-6">
                <li><strong>Download the Excel template</strong> below. Keep its column names and the Products sheet unchanged.</li>
                <li>Enter <strong>Product name, SKU, Brand and Category</strong>. The Brand and Category must already exist in the selected branch.</li>
                <li>Fill <strong>Initial quantity</strong> as a whole number (0 or greater), then enter purchase, retail, wholesale and minimum-selling prices.</li>
                <li><strong>Supplier and Rack</strong> are optional; if provided, they must exist in the selected physical branch. Use the rack code, not the rack name.</li>
                <li>For each variant, enter its <strong>Attribute</strong> and <strong>Value</strong> (for example, Color / Black). Keep each variant on its own row. For products without variants, leave those two cells empty.</li>
                <li>Save as <strong>.xlsx</strong>, then click <strong>Choose Excel file</strong>. Existing SKUs are rejected; this is a new-product import, not a bulk stock update.</li>
              </ol>
              <div className="rounded-xl border bg-muted/30 p-4 text-xs leading-5 text-muted-foreground">
                <strong className="text-foreground">Important:</strong> In Export, “Initial quantity” is populated from the product's <strong>current physical stock</strong> for easy reimport. It is not a historical opening-stock audit. Do not reimport an export into a branch that already has the same SKUs.
              </div>
              <a
                href={`${process.env.PUBLIC_URL || ""}/templates/product_import_template.xlsx`}
                download="product_import_template.xlsx"
                className="inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-semibold hover:bg-muted"
              >
                <Download className="h-4 w-4" /> Download Excel template
              </a>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
              <Button type="button" variant="outline" disabled={importing} onClick={() => setShowImportGuide(false)}>Cancel</Button>
              <Button type="button" disabled={importing || !importBranchId} onClick={() => importInputRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" />{importing ? "Importing..." : "Choose Excel file"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Visible products",
            value: productData.count || 0,
            icon: Package,
            note: productSummary.filtered
              ? "Matching current filters"
              : "Available in catalogue",
          },
          {
            label: "Active on page",
            value: productSummary.active,
            icon: PackageCheck,
            note: `${productSummary.visible} rows currently shown`,
          },
          {
            label: "Available stock",
            value: productSummary.stock,
            icon: Layers3,
            note: isAllBranches
              ? "Across displayed branches"
              : "For selected branch",
          },
          {
            label: "Catalogue filters",
            value: productSummary.filtered ? "Applied" : "All",
            icon: Tags,
            note: productSummary.filtered
              ? "Use clear to reset"
              : "No filters applied",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-slate-950/70"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                    {card.note}
                  </p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {isAllBranches && (
        <div className="mb-4 rounded-xl border border-blue-400/20 bg-blue-500/10 px-4 py-3 text-sm text-blue-100">
          All Branches is selected. Each product is shown once per branch, with
          the available quantity totalled across all attributes.
        </div>
      )}

      <section className="product-directory rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-950/70">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Product directory
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Search and filter the catalogue before reviewing stock and storage
              details.
            </p>
          </div>
        </div>
        <div className="product-directory-filters mb-4 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-[240px]">
            <SearchInput
              value={search}
              onChange={(value) => updateParam("search", value)}
              placeholder="Search name, SKU, barcode or model…"
            />
          </div>

          <Select
            value={brand || "all"}
            onValueChange={(value) =>
              updateParam("brand", value === "all" ? "" : value)
            }
          >
            <SelectTrigger className="h-10 w-full sm:w-44 border-slate-200 bg-white text-sm dark:border-white/10 dark:bg-slate-900">
              <SelectValue placeholder="All brands" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="all">All brands</SelectItem>

              {brandOptions.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={category || "all"}
            onValueChange={(value) =>
              updateParam("category", value === "all" ? "" : value)
            }
          >
            <SelectTrigger className="h-10 w-full sm:w-48 border-slate-200 bg-white text-sm dark:border-white/10 dark:bg-slate-900">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>

              {categoryOptions.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={status || "all"} onValueChange={(value) => updateParam("status", value === "all" ? "" : value)}>
            <SelectTrigger className="h-10 w-full sm:w-40 border-slate-200 bg-white text-sm dark:border-white/10 dark:bg-slate-900">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>

          {(search || brand || category || status) && (
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => setSearchParams({ page: "1" })}
            >
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          rowKey="product_row_key"
          columns={columns}
          showAuditColumns={false}
          error={productsQuery.isError ? productsQuery.error : null}
          onRetry={() => productsQuery.refetch()}
          data={productData.results}
          isLoading={
            productsQuery.isLoading ||
            (isAllBranches && allBranchStockQuery.isLoading)
          }
          page={page}
          pageSize={pageSize}
          pageSizeOptions={[12, 20, 50, 100]}
          onPageSizeChange={(size) => {
            const next = new URLSearchParams(searchParams);
            next.set("page_size", String(size));
            next.set("page", "1");
            filterParamsRef.current = next;
            setSearchParams(next);
          }}
          total={productData.count}
          infiniteScroll
          hasMore={productsQuery.hasNextPage}
          onLoadMore={productsQuery.fetchNextPage}
          isLoadingMore={productsQuery.isFetchingNextPage}
        />
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
        title="Delete product?"
        description={`Are you sure you want to delete ${
          deleteTarget?.product_name || "this product"
        }? This action cannot be undone.`}
        confirmLabel={deleteMutation.isPending ? "Deleting..." : "Delete"}
        destructive
        onConfirm={() => {
          if (deleteTarget?.id) {
            deleteMutation.mutate(deleteTarget);
          }
        }}
      />
    </div>
  );
}

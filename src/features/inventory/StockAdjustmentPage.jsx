import React from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import {
  ArrowLeft,
  Plus,
  ChevronDown,
  Download,
  Clock3,
  FilterX,
  MinusCircle,
  Pencil,
  PlusCircle,
  RefreshCcw,
  Save,
  Search,
  SlidersHorizontal,
  Warehouse,
  X,
} from "lucide-react";
import { toast } from "sonner";

import api, { getApiErrorDetails, unwrap } from "@/lib/api";
import { RackPicker } from "@/components/inventory/RackPicker";
import { useListQuery, DataTable } from "@/hooks/useListQuery";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import "./stock-adjustment-list-standard.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const normalizeList = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.results)) return value.results;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.data?.results)) return value.data.results;
  return [];
};

const emptyAdjustment = (branchId = "") => ({
  branch: branchId ? String(branchId) : "",
  product: "",
  variant: "",
  rack_id: "",
  adjustment_type: "DEDUCT",
  quantity: 1,
  reason: "",
  remarks: "",
});

const formatTime = (value) => {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString();
};

const getSignedQuantity = (adjustment) => {
  if (Number.isFinite(Number(adjustment?.signed_quantity))) {
    return Number(adjustment.signed_quantity);
  }

  const quantity = Number(adjustment?.quantity || 0);
  return adjustment?.adjustment_type === "DEDUCT" ? -quantity : quantity;
};

const getVariantLabel = (variant) => {
  if (!variant) return "Base product";

  if (variant.display_name) return variant.display_name;
  if (variant.variant_label) return variant.variant_label;
  if (variant.variant_name) return variant.variant_name;
  if (variant.name) return variant.name;
  if (variant.attributes_display) return variant.attributes_display;

  const attributeValues = Object.values(variant.attributes || {}).filter(
    (value) => value !== null && value !== undefined && String(value).trim(),
  );

  return attributeValues.length ? attributeValues.join(" / ") : "Variant";
};

function SearchableProductSelect({
  value,
  products,
  disabled = false,
  placeholder = "Select product",
  searchPlaceholder = "Search product or SKU",
  getValue = (product) => String(product.id),
  getLabel = (product) => `${product.product_name} — ${product.sku}`,
  onChange,
}) {
  const wrapperRef = React.useRef(null);
  const searchRef = React.useRef(null);
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const selectedProduct = React.useMemo(
    () => products.find((product) => getValue(product) === String(value || "")),
    [products, value, getValue],
  );

  const filteredProducts = React.useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return products;

    return products.filter((product) =>
      [
        product.product_name,
        product.sku,
        product.barcode,
        product.category_name,
        product.brand_name,
        product.variant_label,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [products, search]);

  React.useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  React.useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative mt-2">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setOpen((current) => !current);
            setSearch("");
          }
        }}
        className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="truncate">
          {selectedProduct ? getLabel(selectedProduct) : placeholder}
        </span>
        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md">
          <div className="border-b bg-popover p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setOpen(false);
                }}
                placeholder={searchPlaceholder}
                className="h-9 pl-9"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1">
            {filteredProducts.length ? (
              filteredProducts.map((product) => {
                const optionValue = getValue(product);

                return (
                  <button
                    key={optionValue}
                    type="button"
                    onClick={() => {
                      onChange(optionValue);
                      setOpen(false);
                      setSearch("");
                    }}
                    className="flex w-full items-center rounded-sm px-2 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground"
                  >
                    {getLabel(product)}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                No matching products
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ProductSearchInput({
  products,
  value,
  disabled = false,
  placeholder = "Search and select product",
  onChange,
}) {
  const wrapperRef = React.useRef(null);
  const selectedProduct = React.useMemo(
    () => products.find((item) => String(item.id) === String(value || "")),
    [products, value],
  );
  const [productSearch, setProductSearch] = React.useState("");
  const [productSearchOpen, setProductSearchOpen] = React.useState(false);

  React.useEffect(() => {
    setProductSearch(
      selectedProduct
        ? `${selectedProduct.product_name} — ${selectedProduct.sku || "No SKU"}`
        : "",
    );
  }, [selectedProduct]);

  const filteredProducts = React.useMemo(() => {
    const query = productSearch.trim().toLowerCase();
    if (!query || selectedProduct) return products;

    return products.filter((product) =>
      [
        product.product_name,
        product.sku,
        product.barcode,
        product.brand_name,
        product.category_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [products, productSearch, selectedProduct]);

  React.useEffect(() => {
    const close = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setProductSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={wrapperRef} className="relative mt-2">
      <Input
        value={productSearch}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => setProductSearchOpen(true)}
        onChange={(event) => {
          const nextValue = event.target.value;
          setProductSearch(nextValue);
          setProductSearchOpen(true);

          if (
            selectedProduct &&
            nextValue !==
              `${selectedProduct.product_name} — ${selectedProduct.sku || "No SKU"}`
          ) {
            onChange("");
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setProductSearchOpen(false);
        }}
        placeholder={placeholder}
      />

      {productSearchOpen && !disabled ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
          {filteredProducts.length ? (
            filteredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => {
                  onChange(String(product.id));
                  setProductSearch(
                    `${product.product_name} — ${product.sku || "No SKU"}`,
                  );
                  setProductSearchOpen(false);
                }}
                className="flex w-full flex-col rounded-sm px-3 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground"
              >
                <span className="font-medium">{product.product_name}</span>
                <span className="text-xs text-muted-foreground">
                  {product.sku || "No SKU"}
                  {product.brand_name ? ` · ${product.brand_name}` : ""}
                  {product.category_name ? ` · ${product.category_name}` : ""}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">
              No matching products
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function AdjustmentFields({
  values,
  update,
  branches,
  products,
  variants,
  stock,
  disabled = false,
  errors = {},
}) {
  const availableQuantity = Number(
    stock?.available_stock ?? stock?.available_quantity ?? 0,
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
        <Warehouse className="mr-2 inline h-4 w-4" />
        Branch is controlled by the global branch filter.
      </div>

      <div>
        <Label>Product *</Label>
        <ProductSearchInput
          value={values.product}
          products={products}
          disabled={disabled || !values.branch}
          onChange={(value) => update("product", value)}
        />
        {errors.product && (
          <p className="mt-1 text-xs text-red-500">{errors.product}</p>
        )}
      </div>

      <div>
        <Label>Variant</Label>
        <Select
          value={values.variant || "__base__"}
          disabled={disabled || !values.product || !variants.length}
          onValueChange={(value) =>
            update("variant", value === "__base__" ? "" : value)
          }
        >
          <SelectTrigger className="mt-2">
            <SelectValue
              placeholder={variants.length ? "Select variant" : "Base product"}
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__base__">Base product</SelectItem>
            {variants.map((variant) => (
              <SelectItem key={variant.id} value={String(variant.id)}>
                {getVariantLabel(variant)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.variant && (
          <p className="mt-1 text-xs text-red-500">{errors.variant}</p>
        )}
      </div>

      <div>
        <Label>Available quantity</Label>
        <Input className="mt-2" value={availableQuantity} readOnly />
      </div>

      <div className="md:col-span-2">
        <Label>Adjustment Type *</Label>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => update("adjustment_type", "ADD")}
            className={`rounded-xl border border-white/10 bg-white/[0.02] p-4 text-left transition ${
              values.adjustment_type === "ADD"
                ? "border-emerald-500/40 bg-emerald-500/10 ring-1 ring-emerald-500/20"
                : "hover:border-emerald-300"
            }`}
          >
            <span className="flex items-center gap-2 font-semibold">
              <PlusCircle className="h-5 w-5 text-emerald-500" />
              Increase Stock
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Add the entered quantity to inventory.
            </span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => update("adjustment_type", "DEDUCT")}
            className={`rounded-xl border border-white/10 bg-white/[0.02] p-4 text-left transition ${
              values.adjustment_type === "DEDUCT"
                ? "border-red-500/40 bg-red-500/10 ring-1 ring-red-500/20"
                : "hover:border-rose-300"
            }`}
          >
            <span className="flex items-center gap-2 font-semibold">
              <MinusCircle className="h-5 w-5 text-rose-500" />
              Decrease Stock
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Remove the entered quantity from available inventory.
            </span>
          </button>
        </div>
      </div>

      <div>
        <Label>Quantity *</Label>
        <Input
          type="number"
          min="1"
          step="1"
          className="mt-2"
          disabled={disabled}
          value={values.quantity}
          onChange={(event) => update("quantity", event.target.value)}
        />
        {errors.quantity && (
          <p className="mt-1 text-xs text-red-500">{errors.quantity}</p>
        )}
      </div>

      <div>
        <Label>Reason *</Label>
        <Input
          className="mt-2"
          disabled={disabled}
          value={values.reason}
          onChange={(event) => update("reason", event.target.value)}
          placeholder="Stock count correction"
        />
        {errors.reason && (
          <p className="mt-1 text-xs text-red-500">{errors.reason}</p>
        )}
      </div>

      <div className="md:col-span-2">
        <Label>Remarks</Label>
        <Textarea
          className="mt-2 min-h-24"
          disabled={disabled}
          value={values.remarks}
          onChange={(event) => update("remarks", event.target.value)}
          placeholder="Optional supporting details"
        />
      </div>
    </div>
  );
}

export default function StockAdjustmentPage({ mode = "list" }) {
  const isCreatePage = mode === "create";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { branchId, branchParams } = useActiveBranchFilter();

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [allocationQty, setAllocationQty] = React.useState("");
  const [allocating, setAllocating] = React.useState(false);
  const [pendingAdjustment, setPendingAdjustment] = React.useState(null);

  const [historyType, setHistoryType] = React.useState("__all__");
  const [historyPageSize, setHistoryPageSize] = React.useState(12);
  const [exportingHistory, setExportingHistory] = React.useState(false);

  const [editOpen, setEditOpen] = React.useState(false);
  const [editingAdjustment, setEditingAdjustment] = React.useState(null);
  const [editForm, setEditForm] = React.useState(() =>
    emptyAdjustment(branchId),
  );
  const [editErrors, setEditErrors] = React.useState({});

  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: emptyAdjustment(branchId),
  });

  const selectedBranchId = watch("branch");
  const selectedProductId = watch("product");
  const selectedVariantId = watch("variant");
  const selectedRackId = watch("rack_id");

  const { data: branchResponse } = useQuery({
    queryKey: ["adjustment-branches"],
    queryFn: async () =>
      unwrap(await api.get("/branches/", { params: { page_size: 500 } })),
  });

  const { data: productResponse } = useQuery({
    queryKey: ["adjustment-products", selectedBranchId],
    queryFn: async () =>
      unwrap(
        await api.get("/products/", {
          params: {
            page_size: 500,
            is_active: true,
            branch: selectedBranchId || undefined,
          },
        }),
      ),
    enabled: isCreatePage && Boolean(selectedBranchId),
  });

  const { data: stockResponse } = useQuery({
    queryKey: [
      "stock-adjustment-options",
      selectedBranchId,
      selectedProductId,
      selectedVariantId,
    ],
    queryFn: async () =>
      unwrap(
        await api.get("/inventory/stock/adjustment-options/", {
          params: {
            branch: selectedBranchId,
            product: selectedProductId,
            variant: selectedVariantId || undefined,
          },
        }),
      ),
    enabled: isCreatePage && Boolean(selectedBranchId && selectedProductId),
    staleTime: 0,
  });

  const { data: editProductsResponse } = useQuery({
    queryKey: ["adjustment-edit-products", editForm.branch],
    queryFn: async () =>
      unwrap(
        await api.get("/products/", {
          params: {
            page_size: 500,
            is_active: true,
            branch: editForm.branch || undefined,
          },
        }),
      ),
    enabled: editOpen && Boolean(editForm.branch),
  });

  const { data: editStockResponse } = useQuery({
    queryKey: [
      "stock-adjustment-edit-options",
      editForm.branch,
      editForm.product,
      editForm.variant,
    ],
    queryFn: async () =>
      unwrap(
        await api.get("/inventory/stock/adjustment-options/", {
          params: {
            branch: editForm.branch,
            product: editForm.product,
            variant: editForm.variant || undefined,
          },
        }),
      ),
    enabled: editOpen && Boolean(editForm.branch && editForm.product),
    staleTime: 0,
  });

  const adjustmentListParams = React.useMemo(
    () => ({
      ...branchParams,
      adjustment_type: historyType !== "__all__" ? historyType : undefined,
      page_size: historyPageSize,
    }),
    [branchParams, historyType, historyPageSize],
  );

  const {
    query: adjustmentQuery,
    page: adjustmentPage,
    setPage: setAdjustmentPage,
  } = useListQuery(
    "stock-adjustments",
    "/inventory/adjustments/",
    adjustmentListParams,
  );

  const branches = React.useMemo(
    () => normalizeList(branchResponse),
    [branchResponse],
  );

  const visibleBranches = React.useMemo(
    () =>
      branchId
        ? branches.filter((branch) => String(branch.id) === String(branchId))
        : branches,
    [branches, branchId],
  );

  const products = normalizeList(productResponse);
  const editProducts = normalizeList(editProductsResponse);

  const selectedProduct = products.find(
    (product) => String(product.id) === String(selectedProductId),
  );
  const editSelectedProduct = editProducts.find(
    (product) => String(product.id) === String(editForm.product),
  );

  const variants = (selectedProduct?.variants || []).filter(
    (variant) => variant.is_active !== false && !variant.is_base,
  );
  const editVariants = (editSelectedProduct?.variants || []).filter(
    (variant) => variant.is_active !== false && !variant.is_base,
  );

  const selectedStock = stockResponse || null;
  const editStock = editStockResponse || null;

  const adjustmentPayload = adjustmentQuery.data || {
    results: [],
    count: 0,
  };
  const adjustments = normalizeList(adjustmentPayload);

  React.useEffect(() => {
    setValue("product", "");
    setValue("variant", "");
    setValue("rack_id", "");
  }, [selectedBranchId, setValue]);

  React.useEffect(() => {
    setValue("variant", "");
    setValue("rack_id", "");
  }, [selectedProductId, setValue]);

  React.useEffect(() => {
    if (branchId) {
      setValue("branch", String(branchId));
    } else {
    }
  }, [branchId, setValue]);

  const refreshInventory = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["stock-adjustments"],
        exact: false,
      }),
      queryClient.invalidateQueries({
        queryKey: ["stock-overview"],
        exact: false,
      }),
      queryClient.invalidateQueries({
        queryKey: ["stock-movements"],
        exact: false,
      }),
      queryClient.invalidateQueries({
        queryKey: ["low-stock"],
        exact: false,
      }),
      queryClient.invalidateQueries({
        queryKey: ["stock-adjustment-options"],
        exact: false,
      }),
      queryClient.invalidateQueries({
        queryKey: ["stock-adjustment-edit-options"],
        exact: false,
      }),
    ]);

    await adjustmentQuery.refetch();
  };

  const createMutation = useMutation({
    mutationFn: async (payload) =>
      api.post("/inventory/adjustments/", payload, {
        skipGlobalErrorToast: true,
      }),
    onSuccess: async () => {
      await refreshInventory();
      toast.success("Stock adjusted successfully.");
      reset(emptyAdjustment(branchId));
      navigate("/inventory/adjustments");
    },
    onError: (error) => {
      const details = getApiErrorDetails(error);
      toast.error(details.title || "Unable to adjust stock", {
        description:
          details.summary ||
          details.message ||
          "Review the stock quantity and adjustment fields.",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload) =>
      api.patch(`/inventory/adjustments/${editingAdjustment.id}/`, payload, {
        skipGlobalErrorToast: true,
      }),
    onSuccess: async () => {
      await refreshInventory();
      toast.success("Stock adjustment updated and inventory recalculated.");
      setEditOpen(false);
      setEditingAdjustment(null);
      setEditForm(emptyAdjustment(branchId));
      setEditErrors({});
    },
    onError: (error) => {
      const details = getApiErrorDetails(error);
      toast.error(details.title || "Unable to update stock adjustment", {
        description:
          details.summary ||
          details.message ||
          "The edited values could not be applied to inventory.",
      });
    },
  });

  const validateValues = (values, stock, isEdit = false) => {
    const next = {};
    if (!values.rack_id) next.rack_id = "Select a rack for this adjustment.";

    if (!values.branch) next.branch = "Branch is required.";
    if (!values.product) next.product = "Product is required.";

    const selected = isEdit
      ? editProducts.find(
          (product) => String(product.id) === String(values.product),
        )
      : products.find(
          (product) => String(product.id) === String(values.product),
        );

    if (selected?.has_variants && !values.variant) {
      next.variant = "Select a product variant.";
    }

    if (Number(values.quantity || 0) <= 0) {
      next.quantity = "Quantity must be greater than zero.";
    }

    if (!String(values.reason || "").trim()) {
      next.reason = "Reason is required.";
    }

    if (values.adjustment_type === "DEDUCT" && stock) {
      const available = Number(
        stock.available_stock ?? stock.available_quantity ?? 0,
      );

      /*
       * During edit, the API first reverses the original adjustment.
       * Add the original deduction back when validating the same stock target.
       */
      const originalSigned = isEdit ? getSignedQuantity(editingAdjustment) : 0;

      const sameTarget =
        isEdit &&
        String(editingAdjustment?.branch) === String(values.branch) &&
        String(editingAdjustment?.product) === String(values.product) &&
        String(editingAdjustment?.variant || "") ===
          String(values.variant || "");

      const reversibleAmount =
        sameTarget && originalSigned < 0 ? Math.abs(originalSigned) : 0;

      if (Number(values.quantity) > available + reversibleAmount) {
        next.quantity = `Only ${available + reversibleAmount} units will be available after reversing the original adjustment.`;
      }
    }

    return next;
  };

  const submit = (values) => {
    const next = validateValues(values, selectedStock, false);

    if (Object.keys(next).length) {
      Object.entries(next).forEach(([field, message]) => {
        toast.error(message);
        if (field in values) {
          setValue(field, values[field], { shouldValidate: true });
        }
      });
      return;
    }

    setPendingAdjustment({
      branch: Number(values.branch),
      product: Number(values.product),
      variant: values.variant ? Number(values.variant) : null,
      rack_id: Number(values.rack_id),
      adjustment_type: values.adjustment_type,
      quantity: Number(values.quantity),
      reason: values.reason.trim(),
      remarks: values.remarks?.trim() || "",
    });

    setConfirmOpen(true);
  };

  const confirmAdjustment = async () => {
    if (!pendingAdjustment) return;

    setConfirmOpen(false);
    await createMutation.mutateAsync(pendingAdjustment);
    setPendingAdjustment(null);
  };

  const openEdit = (adjustment) => {
    if (adjustment.rack_id) {
      toast.error("Rack adjustments are immutable for audit safety. Create a corrective adjustment for the same rack instead.");
      return;
    }
    setEditingAdjustment(adjustment);
    setEditErrors({});
    setEditForm({
      branch: String(adjustment.branch || ""),
      product: String(adjustment.product || ""),
      variant: adjustment.variant ? String(adjustment.variant) : "",
      adjustment_type: adjustment.adjustment_type || "DEDUCT",
      quantity: Number(adjustment.quantity || 1),
      reason: adjustment.reason || "",
      remarks: adjustment.remarks || "",
    });
    setEditOpen(true);
  };

  const updateEditField = (field, value) => {
    setEditForm((current) => {
      const next = { ...current, [field]: value };

      if (field === "branch") {
        next.product = "";
        next.variant = "";
      }

      if (field === "product") {
        next.variant = "";
      }

      return next;
    });

    setEditErrors((current) => ({ ...current, [field]: "" }));
  };

  const saveEdit = () => {
    if (!editingAdjustment) return;

    const next = validateValues(editForm, editStock, true);
    setEditErrors(next);

    if (Object.keys(next).length) {
      toast.error("Complete the required adjustment fields.");
      return;
    }

    updateMutation.mutate({
      branch: Number(editForm.branch),
      product: Number(editForm.product),
      variant: editForm.variant ? Number(editForm.variant) : null,
      adjustment_type: editForm.adjustment_type,
      quantity: Number(editForm.quantity),
      reason: editForm.reason.trim(),
      remarks: editForm.remarks.trim(),
    });
  };

  const selectedHistoryBranchLabel = branchId
    ? branches.find((item) => String(item.id) === String(branchId))
        ?.branch_name ||
      branches.find((item) => String(item.id) === String(branchId))
        ?.branch_code ||
      `Branch ${branchId}`
    : "All branches";

  const clearHistoryFilters = () => {
    setHistoryType("__all__");
    setAdjustmentPage(1);
  };

  // Export all matching records, not merely the currently displayed page.
  // Each page is requested through the existing, permission-checked tenant API.
  const exportAdjustmentHistory = async () => {
    if (exportingHistory) return;
    setExportingHistory(true);
    try {
      const rows = [];
      for (let pageNumber = 1; ; pageNumber += 1) {
        const payload = unwrap(await api.get("/inventory/adjustments/", {
          params: { ...adjustmentListParams, page: pageNumber, page_size: 500 },
        }));
        const batch = normalizeList(payload);
        rows.push(...batch);
        if (!batch.length || rows.length >= Number(payload?.count ?? rows.length) || batch.length < 500) break;
      }
      if (!rows.length) {
        toast.info("No stock adjustments to export for these filters.");
        return;
      }
      const headers = ["Adjustment No", "Date", "Branch", "Product", "SKU", "Variant", "Type", "Quantity", "Signed Quantity", "Reason", "Remarks", "Status"];
      const values = rows.map((item) => [
        item.adjustment_number, item.adjusted_at || item.created_at, item.branch_code || item.branch_name,
        item.product_name, item.sku, item.variant_label, item.adjustment_type, item.quantity,
        getSignedQuantity(item), item.reason, item.remarks, item.status,
      ]);
      const quote = (value) => {
        const text = String(value ?? "");
        // Prevent spreadsheet formula injection from free-text reason/remarks.
        const safe = /^[\s]*[=+@-]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text.trim()) ? `'${text}` : text;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const csv = [headers, ...values].map((row) => row.map(quote).join(",")).join("\r\n");
      const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `stock_adjustments_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} stock adjustments.`);
    } catch (error) {
      toast.error(getApiErrorDetails(error)?.message || "Could not export stock adjustments.");
    } finally {
      setExportingHistory(false);
    }
  };

  const hasHistoryFilters = historyType !== "__all__";

  const adjustmentColumns = [
    {
      key: "adjustment_date",
      header: "Date",
      sortKey: "created_at",
      cell: (item) => formatDate(item.adjusted_at || item.created_at),
    },
    {
      key: "adjustment_time",
      header: "Time",
      sortKey: "created_at",
      cell: (item) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs">
          <Clock3 className="h-3.5 w-3.5 text-muted-foreground" />
          {formatTime(item.adjusted_at || item.created_at)}
        </span>
      ),
    },
    {
      key: "product_name",
      header: "Product",
      sortKey: "product__product_name",
      cell: (item) => (
        <div>
          <div className="font-medium text-foreground">
            {item.product_name || "—"}
          </div>
          <div className="text-xs text-muted-foreground">
            {item.variant_label && item.variant_label !== "Base product"
              ? item.variant_label
              : item.sku || "Base product"}
          </div>
        </div>
      ),
    },
    {
      key: "branch_code",
      header: "Branch",
      sortKey: "branch__branch_code",
      cell: (item) => item.branch_code || item.branch_name || "—",
    },
    {
      key: "adjustment_type",
      header: "Type",
      cell: (item) => (
        <span
          className={
            item.adjustment_type === "ADD"
              ? "font-medium text-emerald-600"
              : "font-medium text-rose-600"
          }
        >
          {item.adjustment_type === "ADD" ? "Increase" : "Decrease"}
        </span>
      ),
    },
    {
      key: "signed_quantity",
      header: "Qty",
      align: "right",
      cell: (item) => {
        const value = getSignedQuantity(item);

        return (
          <span className="font-mono font-semibold">
            {value > 0 ? "+" : ""}
            {value}
          </span>
        );
      },
    },
    {
      key: "reason",
      header: "Reason",
      cell: (item) => item.reason || "—",
    },
    {
      key: "status",
      header: "Status",
      cell: (item) => (
        <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          {item.status || "APPROVED"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (item) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => openEdit(item)}
        >
          <Pencil className="mr-2 h-4 w-4" />
          Edit
        </Button>
      ),
    },
  ];

  return (
    <div
      data-stock-module="stock-adjustments"
      className="stock-module-page stock-workspace stock-adjustment-standard w-full space-y-5 pb-10"
    >
      <section className="relative overflow-hidden rounded-[28px] border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] px-6 py-7 text-white shadow-xl sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/10 text-amber-300 shadow-inner backdrop-blur">
              <SlidersHorizontal className="h-6 w-6" />
            </div>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.15em] text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-300">
                  Inventory control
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
                {isCreatePage ? "New Stock Adjustment" : "Stock Adjustments"}
              </h1>
              <p
                className="mt-2 max-w-2xl text-sm leading-6"
                style={{ color: "#f1f5f9" }}
              >
                {isCreatePage
                  ? `Record a rack-specific stock correction for ${selectedHistoryBranchLabel}.`
                  : `View and manage inventory corrections for ${selectedHistoryBranchLabel}.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isCreatePage ? (
              <Button type="button" variant="outline" onClick={() => navigate("/inventory/adjustments")}
                className="border-sky-100/50 bg-white/10 !text-white hover:bg-white/20 hover:!text-white">
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Adjustments
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={exportAdjustmentHistory}
                  disabled={exportingHistory || adjustmentQuery.isLoading}
                  className="border-sky-100/50 bg-white/10 !text-white hover:bg-white/20 hover:!text-white">
                  <Download className="mr-2 h-4 w-4" /> {exportingHistory ? "Exporting..." : "Export CSV"}
                </Button>
                <Button type="button" variant="outline" disabled={adjustmentQuery.isFetching}
                  onClick={() => adjustmentQuery.refetch()}
                  className="border-amber-300 bg-amber-400 !text-slate-950 hover:bg-amber-300 hover:!text-slate-950">
                  <RefreshCcw className={`mr-2 h-4 w-4 ${adjustmentQuery.isFetching ? "animate-spin" : ""}`} /> Refresh
                </Button>
                <Button type="button" onClick={() => navigate("/inventory/adjustments/new")}
                  className="bg-amber-400 !text-slate-950 hover:bg-amber-300 hover:!text-slate-950">
                  <Plus className="mr-2 h-4 w-4" /> Add New Adjustment
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      {!isCreatePage && (
        <div className="stock-adjustment-summary" aria-label="Adjustment overview">
          <div className="stock-adjustment-summary-card">
            <span className="stock-adjustment-summary-label">Matching adjustments</span>
            <strong className="stock-adjustment-summary-count">
              {Number(adjustmentPayload.count ?? adjustments.length ?? 0).toLocaleString()}
            </strong>
            <span className="stock-adjustment-summary-description">Records in the current selection</span>
          </div>
          <div className="stock-adjustment-summary-card">
            <span className="stock-adjustment-summary-label">Current branch scope</span>
            <strong className="stock-adjustment-summary-value" title={selectedHistoryBranchLabel}>
              {selectedHistoryBranchLabel}
            </strong>
            <span className="stock-adjustment-summary-description">Controlled by the global branch selector</span>
          </div>
        </div>
      )}

      {isCreatePage && <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
        <Warehouse className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Every adjustment creates a stock movement and immediately recalculates
          branch inventory.
        </p>
      </div>}

      <div className="w-full">
        {isCreatePage && <form
          onSubmit={handleSubmit(submit)}
          className="stock-operation-form w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-950/70"
        >
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-5 dark:border-white/10 dark:bg-white/[0.025] sm:px-7">
            <h2 className="text-lg font-bold text-foreground">Adjustment information</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Select the product and receiving rack, then enter the stock correction details.
            </p>
          </div>

          <div className="grid items-start gap-5 p-5 lg:grid-cols-2 lg:gap-6 lg:p-7">
            <section className="min-w-0 space-y-5 rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-white/10 dark:bg-white/[0.025] sm:p-6">
              <div className="border-b border-slate-200 pb-3 dark:border-white/10">
                <h3 className="text-base font-bold text-foreground">Product &amp; rack</h3>
                <p className="mt-1 text-xs text-muted-foreground">Choose the product, variant and rack in the active branch.</p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
                <Warehouse className="mr-2 inline h-4 w-4" />
                Branch is automatically selected from the global branch filter.
              </div>

              <div>
                <Label>Product *</Label>
                <Controller
                  name="product"
                  control={control}
                  rules={{ required: "Product is required." }}
                  render={({ field }) => (
                    <ProductSearchInput
                      value={field.value}
                      products={products}
                      disabled={!selectedBranchId}
                      onChange={field.onChange}
                    />
                  )}
                />
                {errors.product && (
                  <p className="mt-1 text-xs text-red-500">
                    {errors.product.message}
                  </p>
                )}
              </div>

              <div>
                <Label>Variant</Label>
                <Controller
                  name="variant"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value || "__base__"}
                      onValueChange={(value) =>
                        field.onChange(value === "__base__" ? "" : value)
                      }
                      disabled={!selectedProductId || !variants.length}
                    >
                      <SelectTrigger className="mt-2">
                        <SelectValue
                          placeholder={
                            variants.length ? "Select variant" : "Base product"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__base__">Base product</SelectItem>
                        {variants.map((variant) => (
                          <SelectItem
                            key={variant.id}
                            value={String(variant.id)}
                          >
                            {getVariantLabel(variant)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div>
                <Label>Available quantity</Label>
                <Input
                  className="mt-2"
                  value={Number(
                    selectedStock?.available_stock ??
                      selectedStock?.available_quantity ??
                      0,
                  )}
                  readOnly
                />
              </div>

              <div>
                <Controller name="rack_id" control={control} rules={{ required: "Select a rack." }}
                  render={({ field }) => <RackPicker
                    branchId={selectedBranchId} value={field.value} onChange={field.onChange}
                    allocations={selectedStock?.racks || []} />}
                />
                {errors.rack_id && <p className="text-xs text-red-500">Select a rack.</p>}
              </div>
              {Number(selectedStock?.unallocated_quantity || 0) > 0 && selectedRackId && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:bg-amber-500/5">
                  <p className="text-xs font-semibold">Existing stock without a rack: {selectedStock.unallocated_quantity} units</p>
                  <p className="mt-1 text-xs text-muted-foreground">Allocate legacy stock before decreasing or transferring it. This does not change total stock. Administrator access required.</p>
                  <div className="mt-3 flex items-center gap-2">
                    <Input type="number" min="1" max={selectedStock.unallocated_quantity} step="1"
                      className="h-10 w-28" value={allocationQty}
                      placeholder="Units" onChange={e => setAllocationQty(e.target.value)} />
                    <Button type="button" size="sm" disabled={allocating || !allocationQty}
                      onClick={async () => {
                        setAllocating(true);
                        try {
                          await api.post('/inventory/rack-allocations/assign-unallocated/', {
                            branch: Number(selectedBranchId), stock_id: selectedStock.stock_id,
                            rack_id: Number(selectedRackId), quantity: Number(allocationQty)
                          });
                          toast.success('Unallocated stock assigned to rack.');
                          setAllocationQty('');
                          await queryClient.invalidateQueries({queryKey: ['stock-adjustment-options']});
                        } catch (e) { toast.error(getApiErrorDetails(e).summary || 'Unable to assign rack stock.'); }
                        finally { setAllocating(false); }
                      }}>{allocating ? 'Assigning...' : 'Assign to rack'}</Button>
                  </div>
                </div>
              )}
            </section>

            <section className="min-w-0 space-y-5 rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-white/10 dark:bg-white/[0.025] sm:p-6">
              <div className="border-b border-slate-200 pb-3 dark:border-white/10">
                <h3 className="text-base font-bold text-foreground">Adjustment details</h3>
                <p className="mt-1 text-xs text-muted-foreground">Choose whether to increase or decrease stock and add a reason.</p>
              </div>

            <div>
              <Label>Adjustment Type *</Label>
              <Controller
                name="adjustment_type"
                control={control}
                render={({ field }) => (
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => field.onChange("ADD")}
                      className={`rounded-xl border p-4 text-left transition ${
                        field.value === "ADD"
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-white/10 bg-white/[0.02]"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold text-foreground">
                        <PlusCircle className="h-5 w-5 text-emerald-500" />
                        Increase Stock
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => field.onChange("DEDUCT")}
                      className={`rounded-xl border p-4 text-left transition ${
                        field.value === "DEDUCT"
                          ? "border-red-500/40 bg-red-500/10"
                          : "border-white/10 bg-white/[0.02]"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold text-foreground">
                        <MinusCircle className="h-5 w-5 text-rose-500" />
                        Decrease Stock
                      </span>
                    </button>
                  </div>
                )}
              />
            </div>

              <div>
                <Label>Quantity *</Label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  className="mt-2"
                  {...register("quantity", {
                    required: "Quantity is required.",
                    min: {
                      value: 1,
                      message: "Quantity must be greater than zero.",
                    },
                  })}
                />
                {errors.quantity && (
                  <p className="mt-1 text-xs text-red-500">
                    {errors.quantity.message}
                  </p>
                )}
              </div>

              <div>
                <Label>Reason *</Label>
                <Input
                  className="mt-2"
                  placeholder="Stock count correction"
                  {...register("reason", {
                    required: "Reason is required.",
                  })}
                />
                {errors.reason && (
                  <p className="mt-1 text-xs text-red-500">
                    {errors.reason.message}
                  </p>
                )}
              </div>

            <div>
              <Label>Remarks</Label>
              <Textarea
                className="mt-2 min-h-24"
                placeholder="Optional supporting details"
                {...register("remarks")}
              />
            </div>
            </section>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-white/10 dark:bg-white/[0.025] sm:px-7">
            <p className="text-xs text-muted-foreground">Please verify the selected rack and quantity before confirming.</p>
            <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={() => navigate("/inventory/adjustments")}>Cancel</Button>
            <Button
              type="submit"
              disabled={isSubmitting || createMutation.isPending}
              className="bg-amber-400 text-slate-950 hover:bg-amber-300"
            >
              {createMutation.isPending ? "Applying..." : "Review Adjustment"}
            </Button>
            </div>
          </div>
        </form>}

        {!isCreatePage && <section className="stock-adjustment-history min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="stock-adjustment-history-toolbar">
            <div className="stock-adjustment-history-heading">
              <h2 className="text-base font-bold text-foreground">Adjustment History</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Review stock corrections by branch and adjustment type.
              </p>
            </div>
            <div className="stock-adjustment-history-controls">
              <div className="stock-adjustment-filter-field">
                <Label htmlFor="stock-adjustment-type-filter">Adjustment type</Label>
                <Select
                  value={historyType}
                  onValueChange={(value) => {
                    setHistoryType(value);
                    setAdjustmentPage(1);
                  }}
                >
                  <SelectTrigger id="stock-adjustment-type-filter" aria-label="Filter by adjustment type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All adjustments</SelectItem>
                    <SelectItem value="ADD">Increase</SelectItem>
                    <SelectItem value="DEDUCT">Decrease</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {hasHistoryFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="stock-adjustment-clear-filter"
                  onClick={clearHistoryFilters}
                >
                  <FilterX className="mr-2 h-4 w-4" /> Clear filters
                </Button>
              ) : null}
            </div>
          </div>

          <div className="stock-adjustment-table-container relative z-0 min-w-0 bg-card">
            <DataTable
              columns={adjustmentColumns}
              data={adjustments}
              isLoading={adjustmentQuery.isLoading}
              page={adjustmentPage}
              pageSize={historyPageSize}
              pageSizeOptions={[12, 20, 50, 100]}
              onPageSizeChange={(size) => {
                setHistoryPageSize(size);
                setAdjustmentPage(1);
              }}
              total={Number(adjustmentPayload.count ?? adjustments.length ?? 0)}
              onPageChange={setAdjustmentPage}
              emptyTitle="No adjustments found"
              emptyDescription="Stock adjustments will appear here."
            />
          </div>
        </section>}
      </div>

      <Dialog open={isCreatePage && confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="border-white/10 bg-slate-950 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Stock Adjustment</DialogTitle>
            <DialogDescription>
              This changes real inventory immediately and records a stock
              movement.
            </DialogDescription>
          </DialogHeader>

          {pendingAdjustment && (
            <div className="space-y-3 rounded-xl border p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Type</span>
                <strong>
                  {pendingAdjustment.adjustment_type === "ADD"
                    ? "Increase"
                    : "Decrease"}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Quantity</span>
                <strong className="font-mono">
                  {pendingAdjustment.adjustment_type === "ADD" ? "+" : "-"}
                  {pendingAdjustment.quantity}
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Reason</span>
                <strong className="text-right">
                  {pendingAdjustment.reason}
                </strong>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={confirmAdjustment}
              disabled={createMutation.isPending}
            >
              Confirm Adjustment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!isCreatePage && editOpen}
        onOpenChange={(open) => {
          if (!updateMutation.isPending) setEditOpen(open);
        }}
      >
        <DialogContent className="max-h-[94vh] overflow-y-auto border-white/10 bg-slate-950 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Edit stock adjustment</DialogTitle>
            <DialogDescription>
              Edit all adjustment fields. Saving reverses the original stock
              effect and applies the updated values safely.
            </DialogDescription>
          </DialogHeader>

          <AdjustmentFields
            values={editForm}
            update={updateEditField}
            branches={visibleBranches.length ? visibleBranches : branches}
            products={editProducts}
            variants={editVariants}
            stock={editStock}
            errors={editErrors}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={updateMutation.isPending}
              onClick={() => {
                setEditOpen(false);
                setEditingAdjustment(null);
                setEditErrors({});
              }}
            >
              <X className="mr-2 h-4 w-4" />
              Cancel
            </Button>
            <Button
              type="button"
              disabled={updateMutation.isPending}
              onClick={saveEdit}
            >
              <Save className="mr-2 h-4 w-4" />
              {updateMutation.isPending ? "Updating..." : "Update Adjustment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

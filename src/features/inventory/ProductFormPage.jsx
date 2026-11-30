import React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  Search,
  Boxes,
  CheckCircle2,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import api, { unwrap } from "@/lib/api";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const emptyBaseStock = {
  attributes: [],
  racks: [],
  rack_quantities: {},
  initial_stock: 0,
  purchase_price: "",
  retail_price: 0,
  wholesale_price: 0,
  minimum_selling_price: 0,
  is_active: true,
};

const defaults = {
  product_name: "",
  sku: "",
  barcode: "",
  brand: "",
  category: "",
  branch: "",
  supplier: "",
  has_variants: false,
  compatible_models: "",
  condition: "NEW",
  unit: "PCS",
  tax_treatment: "VAT",
  vat_inclusive: true,
  description: "",
  warranty_period_days: 0,
  reorder_level: 5,
  is_active: true,
};

function list(response) {
  const data = unwrap(response);
  return Array.isArray(data) ? data : data?.results || [];
}

function relatedId(item, key) {
  const directValue = item?.[key];
  const detailValue = item?.[`${key}_detail`];

  const value =
    item?.[`${key}_id`] ??
    directValue?.id ??
    detailValue?.id ??
    directValue ??
    "";

  return value === null || value === undefined ? "" : String(value);
}

function savedSupplierId(product, suppliers = []) {
  if (!product) return "";
  const direct = relatedId(product, "supplier") || relatedId(product, "preferred_supplier");
  if (direct && direct !== "[object Object]") return String(direct);

  // Some product read endpoints expose a supplier label without an ID.
  // Match only a uniquely named supplier from the product's own branch.
  const label = String(
    product.supplier_name || product.supplier_detail?.supplier_name || "",
  ).trim().toLocaleLowerCase();
  if (!label) return "";
  const matches = suppliers.filter((entry) =>
    String(entry.supplier_name || entry.name || "").trim().toLocaleLowerCase() === label,
  );
  return matches.length === 1 ? String(matches[0].id) : "";
}

function rackIdOf(value) {
  const id = value && typeof value === "object"
    ? (value.id ?? value.rack_id ?? value.rack?.id ?? value.rack)
    : value;
  return id === undefined || id === null || id === "" ? "" : String(id);
}

function variantFromApi(item) {
  return {
    id: item.id,
    attributes: Object.entries(item.attributes || {}).map(([name, value]) => ({
      name,
      value,
    })),
    racks: Array.from(new Set(
      [...(item.racks || []), ...(item.rack_details || [])]
        .map(rackIdOf).filter(Boolean)
    )),
    rack_quantities: {},
    rack_allocation_dirty: false,
    rack_details: item.rack_details || [],
    // Existing stock is a balance, not a new opening quantity.
    initial_stock: item.current_stock ?? item.available_qty ?? item.total_quantity ?? 0,
    purchase_price: item.purchase_price ?? "",
    retail_price: item.retail_price ?? 0,
    wholesale_price: item.wholesale_price ?? 0,
    minimum_selling_price: item.minimum_selling_price ?? 0,
    is_active: item.is_active ?? true,
  };
}

export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const requestedReturnTo = searchParams.get("return_to") || "";
  const returnTo = requestedReturnTo.startsWith("/sales/invoices")
    ? requestedReturnTo
    : "/inventory/products";
  const { branchId: branchOverride } = useActiveBranchFilter();
  const fileRef = React.useRef(null);
  const hydratedRef = React.useRef(false);
  const previousBranchRef = React.useRef("");
  const formSupplierDirtyRef = React.useRef(false);
  const lastAppliedHeaderBranchRef = React.useRef(undefined);
  const [image, setImage] = React.useState(null);
  const [imagePreview, setImagePreview] = React.useState("");
  const [stockConfirmOpen, setStockConfirmOpen] = React.useState(false);
  const [pendingFormValues, setPendingFormValues] = React.useState(null);
  const [pendingStockChanges, setPendingStockChanges] = React.useState([]);
  const [variants, setVariants] = React.useState([{ ...emptyBaseStock }]);
  const [collapsedVariants, setCollapsedVariants] = React.useState([]);
  // Opening-quantity correction is a separate audited stock action. It never
  // travels with the ordinary product PATCH request.
  const [initialQtyDrafts, setInitialQtyDrafts] = React.useState({});
  const [initialQtySaving, setInitialQtySaving] = React.useState(null);


  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: defaults });
  const selectedBranch = watch("branch");
  const selectedSupplier = watch("supplier");
  const hasVariants = Boolean(watch("has_variants"));

  // Product IDs can overlap across physical tenants. An edit link must
  // fetch the product from its source branch, not the active Consolidated view.
  const editSourceBranch = searchParams.get("branch") || (
    branchOverride && String(branchOverride) !== "1" ? String(branchOverride) : ""
  );
  const { data: product, isLoading: productLoading } = useQuery({
    queryKey: ["product", id, editSourceBranch],
    queryFn: async () => unwrap(await api.get(`/products/${id}/`, {
      params: editSourceBranch ? { branch: editSourceBranch } : {},
    })),
    enabled: isEdit,
    staleTime: 0,
  });
  const initialQuantityBranch = product?.source_branch_id || product?.branch?.id || product?.branch || editSourceBranch;
  const { data: initialQtyInfo, isLoading: initialQtyLoading } = useQuery({
    queryKey: ["product-initial-quantity", id, initialQuantityBranch],
    queryFn: async () => unwrap(await api.get(`/products/${id}/initial-quantity/`, {
      params: { branch: initialQuantityBranch },
    })),
    enabled: isEdit && Boolean(product) && Boolean(initialQuantityBranch),
    staleTime: 0,
  });

  const saveInitialQuantity = async (stock) => {
    const raw = initialQtyDrafts[String(stock.stock_id)] ?? String(stock.current_stock);
    if (!/^\d+$/.test(String(raw).trim()) || !Number.isSafeInteger(Number(raw))) {
      toast.error("Enter a nonnegative whole-number quantity.");
      return;
    }
    const nextQuantity = Number(raw);
    if (nextQuantity === Number(stock.current_stock)) {
      toast.info("Quantity is unchanged.");
      return;
    }
    setInitialQtySaving(stock.stock_id);
    try {
      await api.patch(`/products/${id}/initial-quantity/`, {
        stock_id: stock.stock_id,
        initial_quantity: nextQuantity,
      }, { params: { branch: initialQuantityBranch } });
      setInitialQtyDrafts((current) => {
        const updated = { ...current };
        delete updated[String(stock.stock_id)];
        return updated;
      });
      setVariants((current) => current.map((entry) =>
        String(entry.warehouse_stock_id) === String(stock.stock_id)
          ? { ...entry, initial_stock: nextQuantity,
              warehouse_stocks: (entry.warehouse_stocks || []).map((item) =>
                String(item.id) === String(stock.stock_id) ? { ...item, current_stock: nextQuantity } : item),
            }
          : entry
      ));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-initial-quantity", id] }),
        queryClient.invalidateQueries({ queryKey: ["product", id] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["stocks"] }),
      ]);
      toast.success("Initial quantity corrected and stock movement recorded.");
    } catch (error) {
      const data = error?.response?.data || {};
      const detail = data.initial_quantity || data.detail || data.stock_id || data.errors?.initial_quantity;
      toast.error(Array.isArray(detail) ? detail.join(" ") : typeof detail === "string" ? detail : "Unable to correct initial quantity.");
    } finally {
      setInitialQtySaving(null);
    }
  };

  const { data: brands = [], isLoading: brandsLoading } = useQuery({
    queryKey: ["brands", "product-options", selectedBranch],
    queryFn: async () =>
      list(
        await api.get("/brands/", {
          params: { page_size: 500, is_active: true, branch: selectedBranch },
        }),
      ),
  });
  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories", "product-options", selectedBranch],
    queryFn: async () =>
      list(
        await api.get("/categories/", {
          params: { page_size: 500, is_active: true, branch: selectedBranch },
        }),
      ),
  });
  const { data: branches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ["branches", "product-options"],
    queryFn: async () =>
      list(await api.get("/branches/", { params: { page_size: 500 } })),
  });
  const physicalBranches = React.useMemo(
    () =>
      branches.filter((branch) =>
        ["VAT", "NON_VAT"].includes(String(branch.tax_mode || "").toUpperCase()),
      ),
    [branches],
  );

  const physicalBranchLabel = React.useCallback(
    (branchId) => {
      const branch = branches.find(
        (item) => String(item.id) === String(branchId || ""),
      );
      const code = String(branch?.tax_mode || "").toUpperCase();
      if (code === "VAT") return branch?.branch_name || "VAT branch";
      if (code === "NON_VAT") return branch?.branch_name || "Non-VAT branch";
      return branch?.branch_name || "selected branch";
    },
    [branches],
  );

  const { data: suppliers = [], isLoading: suppliersLoading } = useQuery({
    queryKey: ["suppliers", "product-options", selectedBranch],
    queryFn: async () =>
      list(
        await api.get("/suppliers/", {
          params: {
            page_size: 1000,
            branch: selectedBranch,
          },
          // The global header may be Consolidated. Supplier IDs must come
          // from the physical branch selected for this product.
          headers: { "X-Branch-ID": String(selectedBranch) },
        }),
      ),
    enabled: Boolean(selectedBranch),
    staleTime: 0,
    refetchOnMount: "always",
  });

  React.useEffect(() => {
    if (isEdit || branchesLoading) {
      return;
    }

    const normalizedHeaderBranch =
      branchOverride === null ||
      branchOverride === undefined ||
      branchOverride === ""
        ? null
        : String(branchOverride);

    /*
     * Apply only when the HEADER selection itself changes.
     * This prevents a branch-options refetch from overwriting a branch
     * that the user manually selected inside the product form.
     */
    if (lastAppliedHeaderBranchRef.current === normalizedHeaderBranch) {
      return;
    }

    lastAppliedHeaderBranchRef.current = normalizedHeaderBranch;

    /*
     * "All branches" should not force or clear the product form branch.
     * The user can continue selecting the product branch manually.
     */
    if (normalizedHeaderBranch === null) {
      setValue("branch", "", {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      previousBranchRef.current = "";
      return;
    }

    const matchingBranch = branches.find(
      (branch) => String(branch.id) === normalizedHeaderBranch,
    );

    if (!matchingBranch) {
      console.warn(
        "[Product Form] Header branch was not found in product branch options:",
        {
          branchOverride,
          normalizedHeaderBranch,
          branches,
        },
      );

      /*
       * Allow another attempt when the branch options are refreshed.
       */
      lastAppliedHeaderBranchRef.current = undefined;
      return;
    }

    if (!["VAT", "NON_VAT"].includes(String(matchingBranch.tax_mode || "").toUpperCase())) {
      // BR03 is virtual. Product writes must explicitly target BR01 or BR02.
      setValue("branch", "", {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      setValue("supplier", "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      clearErrors("sku");
      previousBranchRef.current = "";
      return;
    }

    const branchId = String(matchingBranch.id);

    console.log("[Product Form] Applying changed header branch:", {
      branchOverride,
      branchId,
      branchCode: matchingBranch.branch_code,
      branchName: matchingBranch.branch_name,
    });

    setValue("branch", branchId, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });

    /*
     * A rack belongs to a branch. Clear the old rack whenever the header
     * changes the product branch, then load racks for the new branch.
     */

    previousBranchRef.current = branchId;
  }, [
    isEdit,
    branchesLoading,
    branches,
    branchOverride,
    setValue,
    clearErrors,
  ]);
  const {
    data: rackResponse = [],
    isLoading: racksLoading,
    isError: racksError,
    error: racksQueryError,
  } = useQuery({
    queryKey: ["racks", "product-options", selectedBranch],
    queryFn: async () => {
      const response = await api.get("/racks/", {
        params: {
          page_size: 500,
          branch: selectedBranch,
        },
        headers: { "X-Branch-ID": String(selectedBranch) },
      });

      const result = list(response);

      console.group("[Product Form] Rack options");
      console.log("Selected branch:", selectedBranch);
      console.log("Rack API response:", unwrap(response));
      console.log("Normalized racks:", result);
      console.groupEnd();

      return result;
    },
    enabled: Boolean(selectedBranch),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const [showRackForm, setShowRackForm] = React.useState(false);
  const [rackTargetVariantIndex, setRackTargetVariantIndex] =
    React.useState(null);
  const [rackForm, setRackForm] = React.useState({
    rack_code: "",
    rack_name: "",
  });
  const [rackSaving, setRackSaving] = React.useState(false);

  // The request is already scoped to selectedBranch. Some tenant Rack
  // serializers omit branch; do not hide such options as a result.
  const racks = React.useMemo(
    () => rackResponse.filter((rack) => {
      const rackBranchId = rack?.branch_id ?? rack?.branch?.id ?? rack?.branch;
      return rackBranchId === null || rackBranchId === undefined || rackBranchId === "" ||
        String(rackBranchId) === String(selectedBranch);
    }),
    [rackResponse, selectedBranch],
  );

  const refreshRacks = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["racks", "product-options", selectedBranch],
    });
  };

  const addRack = async () => {
    if (!selectedBranch) {
      toast.error("Select a branch before adding a rack.");
      return;
    }

    if (!rackForm.rack_code.trim())
      return toast.error("Rack code is required.");
    setRackSaving(true);
    try {
      const response = await api.post(
        "/racks/",
        {
          branch: Number(selectedBranch),
          rack_code: rackForm.rack_code.trim(),
          rack_name: rackForm.rack_name.trim(),
          is_active: true,
        },
        { skipGlobalErrorToast: true },
      );
      const created = unwrap(response);
      await refreshRacks();

      if (rackTargetVariantIndex !== null) {
        setVariants((current) =>
          current.map((variant, index) =>
            index === rackTargetVariantIndex
              ? {
                  ...variant,
                  racks: Array.from(
                    new Set([...(variant.racks || []), String(created.id)]),
                  ),
                  rack_quantities: { ...(variant.rack_quantities || {}), [String(created.id)]: 0 },
                  rack_allocation_dirty: isEdit ? true : variant.rack_allocation_dirty,
                }
              : variant,
          ),
        );
      }

      setRackForm({ rack_code: "", rack_name: "" });
      setShowRackForm(false);
      setRackTargetVariantIndex(null);
      toast.success("Rack added and assigned to the variant.");
    } catch (error) {
      const message =
        error?.response?.data?.rack_code?.[0] ||
        error?.response?.data?.detail ||
        "Unable to add rack.";
      toast.error(message);
    } finally {
      setRackSaving(false);
    }
  };

  React.useEffect(() => {
    if (
      !product ||
      hydratedRef.current ||
      brandsLoading ||
      categoriesLoading ||
      branchesLoading ||
      suppliersLoading
    )
      return;
    const values = {
      product_name: product.product_name || "",
      sku: product.sku || "",
      barcode: product.barcode || "",
      brand: relatedId(product, "brand"),
      category: relatedId(product, "category"),
      branch: relatedId(product, "branch") || editSourceBranch,
      supplier: savedSupplierId(product, suppliers),
      has_variants: Boolean(product.has_variants),
      compatible_models: product.compatible_models || "",
      condition: product.condition || "NEW",
      unit: product.unit || "PCS",
      tax_treatment: product.tax_treatment || "VAT",
      vat_inclusive:
        (product.tax_treatment || "VAT") === "VAT"
          ? (product.vat_inclusive ?? true)
          : false,
      description: product.description || "",
      warranty_period_days: Number(product.warranty_period_days ?? 0),
      reorder_level: Number(product.reorder_level ?? 0),
      is_active: product.is_active ?? true,
    };
    console.group("[Product Edit] Hydration");
    console.log("Product response:", product);
    console.log("Resolved form values:", values);
    console.log("Brand options:", brands);
    console.log("Category options:", categories);
    console.log("Branch options:", branches);
    console.log("Resolved branch ID:", values.branch);
    console.groupEnd();
    formSupplierDirtyRef.current = false;
    reset(values);
    const apiVariants = (product.variants || []).map(variantFromApi);
    // For non-variant products stock is stored with variant_id=null.
    // Use the actual stock balance when supplied by the detail API.
    const stockRows = Array.isArray(product.stocks) ? product.stocks : [];
    const physicalRackQuantities = product.rack_allocations_by_variant || {};
    const hydratedVariants = apiVariants.map((variant) => {
      const matchingStock = stockRows.find((stock) =>
        product.has_variants
          ? String(stock.variant_id ?? stock.variant ?? "") === String(variant.id)
          : (stock.variant_id == null && stock.variant == null)
      );
      const variantStocks = stockRows.filter((stock) =>
        product.has_variants
          ? String(stock.variant_id ?? stock.variant ?? "") === String(variant.id)
          : (stock.variant_id == null && stock.variant == null)
      );
      const selectedStock = variantStocks[0];
      const allocated = selectedStock
        ? Object.fromEntries((product.rack_allocations || [])
            .filter((item) => String(item.stock_id) === String(selectedStock.id))
            .map((item) => [String(item.rack_id), Number(item.quantity)]))
        : {};
      const selectedRacks = Object.keys(allocated);
      return {
        ...variant,
        racks: selectedRacks,
        rack_quantities: allocated,
        rack_allocation_dirty: false,
        warehouse_stocks: variantStocks,
        warehouse_stock_id: selectedStock?.id ?? null,
        initial_stock: Number(selectedStock?.current_stock ?? variant.initial_stock ?? 0),
      };
    });
    // Base products may return racks on the product instead of a variant.
    // Preserve rack selections so edit mode displays the assigned locations.
    const baseRackIds = [
      ...(product.racks || []), ...(product.rack_details || []),
      ...(product.rack ? [product.rack] : []),
    ].map(rackIdOf).filter(Boolean);
    const baseStocks = stockRows.filter((stock) => stock.variant_id == null && stock.variant == null);
    const selectedBaseStock = baseStocks[0];
    const baseAllocations = selectedBaseStock
      ? Object.fromEntries((product.rack_allocations || [])
          .filter((item) => String(item.stock_id) === String(selectedBaseStock.id))
          .map((item) => [String(item.rack_id), Number(item.quantity)]))
      : {};
    const baseVariant = {
      ...emptyBaseStock,
      racks: Object.keys(baseAllocations),
      rack_quantities: baseAllocations,
      rack_allocation_dirty: false,
      warehouse_stocks: baseStocks,
      warehouse_stock_id: selectedBaseStock?.id ?? null,
      initial_stock: Number(selectedBaseStock?.current_stock ?? product.current_stock ?? 0),
    };
    setVariants(hydratedVariants.length ? hydratedVariants : [baseVariant]);
    setImagePreview(product.product_image_url || product.product_image || "");
    previousBranchRef.current = String(values.branch || "");
    hydratedRef.current = true;
  }, [
    product,
    reset,
    brandsLoading,
    categoriesLoading,
    branchesLoading,
    suppliersLoading,
    brands,
    categories,
    branches,
    suppliers,
  ]);

  // Product details and branch-scoped supplier options arrive independently.
  // Reconcile the saved supplier after the correct branch list is ready; never
  // override a selection the user has already changed in the form.
  React.useEffect(() => {
    if (!isEdit || !product || !hydratedRef.current || !selectedBranch || suppliersLoading) return;
    const productBranch = relatedId(product, "branch") || String(editSourceBranch || "");
    if (productBranch && String(productBranch) !== String(selectedBranch)) return;
    const savedId = savedSupplierId(product, suppliers);
    if (!savedId) return;
    const currentValue = String(selectedSupplier ?? "");
    if (currentValue === savedId) return;
    // An intentional user change (including "No supplier") takes precedence.
    if (formSupplierDirtyRef.current) return;
    setValue("supplier", savedId, { shouldValidate: true });
  }, [isEdit, product, selectedBranch, suppliers, suppliersLoading, selectedSupplier, editSourceBranch, setValue]);

  React.useEffect(() => {
    if (!selectedBranch) {
      previousBranchRef.current = "";
      return;
    }

    if (!hydratedRef.current) {
      previousBranchRef.current = String(selectedBranch);
      return;
    }

    const previousBranch = previousBranchRef.current;

    if (previousBranch && String(previousBranch) !== String(selectedBranch)) {
      console.log(
        "[Product Form] Branch changed manually. Clearing variant racks.",
        {
          previousBranch,
          selectedBranch,
        },
      );

      setVariants((current) =>
        current.map((variant) => ({ ...variant, racks: [], rack_quantities: {}, initial_stock: isEdit ? variant.initial_stock : 0 })),
      );
      formSupplierDirtyRef.current = false;
      setValue("supplier", "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      clearErrors("sku");
    }

    previousBranchRef.current = String(selectedBranch);
  }, [selectedBranch, setValue, clearErrors, isEdit]);

  const updateVariant = (index, field, value) =>
    setVariants((current) =>
      current.map((variant, i) =>
        i === index ? { ...variant, [field]: value } : variant,
      ),
    );

  // Opening quantity is the sum of physical rack entries (never a second balance).
  const setRackOpeningQuantity = (variantIndex, rackId, rawValue) => {
    const parsed = rawValue === "" ? "" : Number(rawValue);
    setVariants((current) => current.map((variant, index) => {
      if (index !== variantIndex) return variant;
      const rack_quantities = {
        ...(variant.rack_quantities || {}),
        [String(rackId)]: parsed,
      };
      const initial_stock = (variant.racks || []).reduce(
        (sum, id) => sum + Number(rack_quantities[String(id)] || 0), 0,
      );
      return { ...variant, rack_quantities, rack_allocation_dirty: isEdit ? true : variant.rack_allocation_dirty, initial_stock: isEdit ? variant.initial_stock : initial_stock };
    }));
  };

  // Move a location allocation to another rack within the SAME warehouse stock row.
  // Physical stock is never changed here; product-save validation still enforces
  // that the total rack allocation does not exceed this row's physical stock.
  const reassignVariantRack = (variantIndex, oldRackId, newRackId) => {
    const previous = String(oldRackId);
    const destination = String(newRackId);
    if (!destination || previous === destination) return;
    setVariants((current) => current.map((variant, index) => {
      if (index !== variantIndex) return variant;
      const existing = (variant.racks || []).map(String);
      if (!existing.includes(previous) || existing.includes(destination)) return variant;
      const quantities = { ...(variant.rack_quantities || {}) };
      const amount = quantities[previous] ?? 0;
      delete quantities[previous];
      quantities[destination] = amount;
      return {
        ...variant,
        racks: existing.map((rackId) => rackId === previous ? destination : rackId),
        rack_quantities: quantities,
        rack_allocation_dirty: isEdit ? true : variant.rack_allocation_dirty,
      };
    }));
  };

  // Repair an existing invalid allocation (e.g. 100 assigned but zero physical
  // units). Clearing it does not increase or otherwise modify physical stock.
  const clearVariantRackAllocations = (variantIndex) => {
    setVariants((current) => current.map((variant, index) => index === variantIndex
      ? {
          ...variant,
          racks: [],
          rack_quantities: {},
          rack_allocation_dirty: isEdit ? true : variant.rack_allocation_dirty,
        }
      : variant));
  };

  const toggleVariantRack = (variantIndex, rackId) => {
    const normalizedRackId = String(rackId);

    setVariants((current) =>
      current.map((variant, index) => {
        if (index !== variantIndex) return variant;

        const currentRacks = (variant.racks || []).map(String);
        const nextRacks = currentRacks.includes(normalizedRackId)
          ? currentRacks.filter((id) => id !== normalizedRackId)
          : [...currentRacks, normalizedRackId];

        const quantities = { ...(variant.rack_quantities || {}) };
        if (!nextRacks.includes(normalizedRackId)) delete quantities[normalizedRackId];
        return {
          ...variant,
          racks: nextRacks,
          rack_quantities: quantities,
          rack_allocation_dirty: isEdit ? true : variant.rack_allocation_dirty,
          initial_stock: isEdit ? variant.initial_stock : nextRacks.reduce(
            (sum, id) => sum + Number(quantities[id] || 0), 0
          ),
        };
      }),
    );
  };
  const getVariantCombinationError = (variant, index) => {
    const combinationNumber = index + 1;
    const attributes = variant.attributes || [];

    if (!attributes.length) {
      return `Complete attribute combination ${combinationNumber} first.`;
    }

    const hasEmptyAttribute = attributes.some(
      (attribute) =>
        !String(attribute.name || "").trim() ||
        !String(attribute.value || "").trim(),
    );

    if (hasEmptyAttribute) {
      return `Complete all attribute names and values in combination ${combinationNumber} first.`;
    }

    const normalizedNames = attributes.map((attribute) =>
      String(attribute.name || "")
        .trim()
        .toLowerCase(),
    );

    if (new Set(normalizedNames).size !== normalizedNames.length) {
      return `Combination ${combinationNumber} contains duplicate attribute names.`;
    }

    return "";
  };

  const addVariant = () => {
    const invalidIndex = variants.findIndex((variant, index) =>
      Boolean(getVariantCombinationError(variant, index)),
    );

    if (invalidIndex !== -1) {
      toast.error(
        getVariantCombinationError(variants[invalidIndex], invalidIndex),
      );
      return;
    }

    setVariants((current) => [
      ...current,
      { ...emptyBaseStock, attributes: [{ name: "", value: "" }] },
    ]);
  };
  const duplicateVariant = (index) => {
    const source = variants[index];
    if (!source) return;
    // Do not copy the database ID or existing stock balance into a new row.
    const duplicate = {
      ...source,
      id: undefined,
      attributes: (source.attributes || []).map((a) => ({ ...a })),
      racks: [...(source.racks || [])],
      initial_stock: 0,
      rack_quantities: {},
      warehouse_stock_id: null,
      warehouse_stocks: [],
      rack_allocation_dirty: false,
    };
    setVariants((current) => [...current.slice(0, index + 1), duplicate, ...current.slice(index + 1)]);
    setCollapsedVariants([]);
    toast.info("Variant duplicated. Change its attributes before saving.");
  };
  const removeVariant = (index) => {
    if (variants.length < 2) return;
    const variant = variants[index];
    if (variant?.id) {
      toast.error("Saved variants cannot be removed from product edit. Use a dedicated stock-safe removal workflow.");
      return;
    }
    setVariants((current) => current.filter((_, i) => i !== index));
    setCollapsedVariants([]);
  };
  const toggleCollapsedVariant = (index) =>
    setCollapsedVariants((current) => current.includes(index)
      ? current.filter((value) => value !== index)
      : [...current, index]);
  const addAttribute = (variantIndex) => {
    const variant = variants[variantIndex];
    const attributes = variant?.attributes || [];

    const hasIncompleteAttribute = attributes.some(
      (attribute) =>
        !String(attribute.name || "").trim() ||
        !String(attribute.value || "").trim(),
    );

    if (hasIncompleteAttribute) {
      toast.error(
        `Complete the existing attribute in combination ${variantIndex + 1} first.`,
      );
      return;
    }

    setVariants((current) =>
      current.map((item, i) =>
        i === variantIndex
          ? {
              ...item,
              attributes: [...item.attributes, { name: "", value: "" }],
            }
          : item,
      ),
    );
  };
  const updateAttribute = (variantIndex, attributeIndex, field, value) =>
    setVariants((current) =>
      current.map((variant, i) =>
        i === variantIndex
          ? {
              ...variant,
              attributes: variant.attributes.map((attribute, j) =>
                j === attributeIndex
                  ? { ...attribute, [field]: value }
                  : attribute,
              ),
            }
          : variant,
      ),
    );
  const removeAttribute = (variantIndex, attributeIndex) =>
    setVariants((current) =>
      current.map((variant, i) =>
        i === variantIndex
          ? {
              ...variant,
              attributes: variant.attributes.filter(
                (_, j) => j !== attributeIndex,
              ),
            }
          : variant,
      ),
    );

  const saveProduct = async (values) => {
    try {
      const normalizedSku = String(values.sku || "").trim();
      const branchLabel = physicalBranchLabel(values.branch);

      // Frontend preflight for immediate feedback. Backend performs the same
      // validation against the physical database, so this is not the security
      // or consistency boundary.
      try {
        const response = await api.get("/products/", {
          params: {
            branch: Number(values.branch),
            search: normalizedSku,
            page_size: 100,
          },
          skipGlobalErrorToast: true,
        });
        const duplicate = list(response).find(
          (item) =>
            String(item.sku || "")
              .trim()
              .toLowerCase() === normalizedSku.toLowerCase() &&
            (!isEdit || String(item.id) !== String(id)),
        );
        if (duplicate) {
          const message = `${normalizedSku} already exists in ${branchLabel}.`;
          setError("sku", { type: "validate", message });
          toast.error(message);
          return;
        }
        clearErrors("sku");
      } catch (preflightError) {
        // Do not block saving if the availability lookup itself fails. The
        // backend still performs authoritative same-database validation.
        console.warn("[Product Form] SKU preflight failed:", preflightError);
      }

      const normalizedVariants = (
        hasVariants ? variants : [variants[0] || emptyBaseStock]
      ).map((variant, index) => {
        const attributes = Object.fromEntries(
          (variant.attributes || [])
            .map((attribute) => [
              String(attribute.name || "").trim(),
              String(attribute.value || "").trim(),
            ])
            .filter(([name, value]) => name && value),
        );
        if (hasVariants && Object.keys(attributes).length === 0)
          throw new Error(`Variant ${index + 1}: add at least one attribute.`);
        // Rack allocation only redistributes existing stock on edit. Never
        // submit it as opening stock or create an ADD stock adjustment.
        if (isEdit && variant.rack_allocation_dirty) {
          if (!variant.warehouse_stock_id) {
            throw new Error(`Variant ${index + 1}: select a warehouse stock row before changing rack allocations.`);
          }
          const allocationTotal = (variant.racks || []).reduce(
            (sum, rackId) => sum + Number((variant.rack_quantities || {})[String(rackId)] || 0), 0
          );
          const invalidQuantity = (variant.racks || []).some((rackId) => {
            const value = Number((variant.rack_quantities || {})[String(rackId)] || 0);
            return !Number.isSafeInteger(value) || value < 0;
          });
          if (invalidQuantity || allocationTotal > Number(variant.initial_stock || 0)) {
            throw new Error(`Variant ${index + 1}: rack quantities must be nonnegative whole numbers and cannot exceed ${variant.initial_stock || 0} physical units.`);
          }
        }
        return {
          ...(variant.id ? { id: variant.id } : {}),
          attributes: hasVariants ? attributes : {},
          // For existing products, only send rack fields when the user changed
          // that warehouse's allocations. Ordinary price/details edits must not
          // rewrite any physical stock row or its rack associations.
          ...(!isEdit || variant.rack_allocation_dirty ? {
            racks: (variant.racks || []).map((rackId) => Number(rackId)),
          } : {}),
          ...(isEdit && variant.rack_allocation_dirty ? {
            warehouse_stock_id: Number(variant.warehouse_stock_id),
            rack_quantities: Object.fromEntries(
              (variant.racks || []).map((rackId) => [String(rackId), Number((variant.rack_quantities || {})[String(rackId)] || 0)])
            ),
          } : {}),
          ...(!isEdit ? { rack_quantities: (() => {
            const ids = (variant.racks || []).map(String);
            const quantities = { ...(variant.rack_quantities || {}) };
            if (ids.length === 1) {
              quantities[ids[0]] = Number(variant.initial_stock || 0);
            }
            const total = ids.reduce((sum, id) => sum + Number(quantities[id] || 0), 0);
            if (!ids.length) {
              throw new Error(`Variant ${index + 1}: add at least one rack for stock allocation.`);
            }
            if (ids.some((id) => !Number.isInteger(Number(quantities[id] || 0)) || Number(quantities[id] || 0) < 0)) {
              throw new Error(`Variant ${index + 1}: rack quantities must be whole numbers of zero or more.`);
            }
            if (total !== Number(variant.initial_stock || 0)) {
              throw new Error(`Variant ${index + 1}: rack quantities must match opening stock.`);
            }
            return quantities;
          })() } : {}),
          // Initial quantity is only valid at creation. Existing stock must
          // never be resubmitted as opening stock during a price edit.
          ...(!isEdit ? { initial_stock: Math.max(0, Number(variant.initial_stock || 0)) } : {}),
          purchase_price:
            variant.purchase_price === "" || variant.purchase_price == null
              ? null
              : Number(variant.purchase_price),
          retail_price: Number(variant.retail_price || 0),
          wholesale_price: Number(variant.wholesale_price || 0),
          minimum_selling_price: Number(variant.minimum_selling_price || 0),
          is_active: variant.is_active ?? true,
        };
      });

      if (hasVariants) {
        const seen = new Set();
        for (const [index, variant] of normalizedVariants.entries()) {
          const signature = JSON.stringify(Object.entries(variant.attributes || {})
            .map(([name, value]) => [name.trim().toLowerCase(), String(value).trim().toLowerCase()])
            .sort(([a], [b]) => a.localeCompare(b)));
          if (seen.has(signature)) {
            throw new Error(`Variant ${index + 1} duplicates another attribute combination. Change its attributes before saving.`);
          }
          seen.add(signature);
        }
      }

      const formData = new FormData();
      const payload = {
        product_name: values.product_name.trim(),
        sku: normalizedSku,
        barcode: values.barcode?.trim() || "",
        brand: Number(values.brand),
        category: Number(values.category),
        branch: Number(values.branch),
        supplier: values.supplier ? Number(values.supplier) : "",
        has_variants: Boolean(values.has_variants),
        compatible_models: values.compatible_models?.trim() || "",
        condition: values.condition,
        unit: values.unit,
        tax_treatment: values.tax_treatment,
        vat_inclusive:
          values.tax_treatment === "VAT"
            ? Boolean(values.vat_inclusive)
            : false,
        description: values.description?.trim() || "",
        warranty_period_days: Number(values.warranty_period_days || 0),
        reorder_level: Number(values.reorder_level || 0),
        is_active: Boolean(values.is_active),
      };
      Object.entries(payload).forEach(([key, value]) =>
        formData.append(key, value),
      );
      formData.append("variants", JSON.stringify(normalizedVariants));
      if (image) formData.append("product_image", image);

      console.group("[Product Form] Submit");
      console.log("Product payload:", payload);
      console.log("Variants payload:", normalizedVariants);
      console.groupEnd();

      if (isEdit) {
        await api.patch(`/products/${id}/`, formData, {
          params: { branch: Number(values.branch) },
        });
      } else {
        await api.post("/products/", formData);
      }

      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["product", id] });
      await queryClient.invalidateQueries({
        queryKey: ["sales-invoice-form-options"],
      });

      toast.success(
        isEdit
          ? "Product updated successfully."
          : "Product created successfully.",
      );

      navigate(!isEdit ? returnTo : "/inventory/products");
    } catch (error) {
      console.error("[Product Form] Save failed:", error);
      const responseData = error?.response?.data || {};
      const skuError =
        responseData?.sku?.[0] ||
        responseData?.sku ||
        responseData?.errors?.sku?.[0] ||
        responseData?.errors?.sku ||
        responseData?.data?.sku?.[0] ||
        responseData?.data?.sku;

      if (skuError) {
        const message = String(skuError);
        setError("sku", { type: "server", message });
        toast.error(message);
        return;
      }

      const rackError = responseData?.racks ?? responseData?.errors?.racks
        ?? responseData?.variants ?? responseData?.errors?.variants;
      if (rackError) {
        const message = Array.isArray(rackError) ? rackError.join(" ") :
          typeof rackError === "string" ? rackError : JSON.stringify(rackError);
        toast.error(message, { duration: 6500 });
      } else if (error instanceof Error && !error.response) {
        toast.error(error.message);
      } else if (!error?.__apiErrorShown) {
        toast.error("Unable to save product.");
      }
    }
  };

  const requestSubmit = async (values) => {
    if (!isEdit || !product) {
      await saveProduct(values);
      return;
    }

    const originalVariants = product.variants || [];
    const nextVariants = hasVariants
      ? variants
      : [variants[0] || emptyBaseStock];

    const changes = nextVariants
      .map((variant, index) => {
        const original = variant.id
          ? originalVariants.find(
              (item) => String(item.id) === String(variant.id),
            )
          : originalVariants[index];
        const before = Number(
          original?.available_qty ?? original?.total_quantity ?? 0,
        );
        const after = Number(variant.initial_stock || 0);
        if (before === after) return null;
        const label = hasVariants
          ? Object.values(
              Object.fromEntries(
                (variant.attributes || []).map((a) => [a.name, a.value]),
              ),
            )
              .filter(Boolean)
              .join(" / ") || `Variant ${index + 1}`
          : "Base product";
        return { label, before, after, difference: after - before };
      })
      .filter(Boolean);

    if (!changes.length) {
      await saveProduct(values);
      return;
    }

    setPendingFormValues(values);
    setPendingStockChanges(changes);
    setStockConfirmOpen(true);
  };

  const confirmProductStockUpdate = async () => {
    if (!pendingFormValues) return;
    setStockConfirmOpen(false);
    await saveProduct(pendingFormValues);
    setPendingFormValues(null);
    setPendingStockChanges([]);
  };

  React.useEffect(() => {
    if (!racksError) return;

    console.error(
      "[Product Form] Rack loading failed:",
      racksQueryError?.response?.data || racksQueryError,
    );
  }, [racksError, racksQueryError]);

  const busy =
    productLoading ||
    brandsLoading ||
    categoriesLoading ||
    branchesLoading ||
    suppliersLoading ||
    (selectedBranch && racksLoading);
  if (isEdit && busy)
    return <div className="p-6">Loading product details...</div>;

  return (
    <div className="w-full space-y-6 pb-10">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] text-white shadow-xl">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.14),transparent_36%),radial-gradient(circle_at_bottom_left,rgba(6,182,212,0.08),transparent_30%)]" />
        <div className="relative flex flex-col gap-5 px-6 py-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-500/20">
              <Boxes className="h-7 w-7" />
            </div>
            <div>
              <p
                className="text-xs font-bold uppercase tracking-[0.18em] !text-sky-200"
                style={{ color: "#bae6fd" }}
              >
                Product management
              </p>
              <h1
                className="mt-1 text-2xl font-extrabold tracking-tight !text-white sm:text-3xl"
                style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
              >
                {isEdit ? "Edit product" : "Create product"}
              </h1>
              <p
                className="mt-2 max-w-2xl text-sm leading-6 !text-slate-100"
                style={{ color: "#f1f5f9" }}
              >
                Maintain catalogue details, branch stock, rack placement,
                variants, tax and selling prices.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl"
            onClick={() => navigate(!isEdit ? returnTo : "/inventory/products")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            {returnTo.startsWith("/sales/invoices")
              ? "Back to Invoice"
              : "Back to products"}
          </Button>
        </div>
      </section>

      <form
        onSubmit={handleSubmit(requestSubmit, (formErrors) => {
          console.error("[Product Form] Validation failed:", formErrors);

          toast.error("Please complete the required fields.");
        })}
        className="space-y-6"
      >
        <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/70 shadow-xl shadow-black/10">
          <div className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.025] px-6 py-4">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Product information
            </h2>

            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Select the physical branch first, then complete the catalogue details and storage locations.
            </p>
          </div>

          <div className="space-y-7 p-6">
            <div className="rounded-xl border border-blue-500/15 bg-blue-500/[0.035] p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-blue-100">Branch selection</h3>

                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Select the physical branch before choosing suppliers and
                  product details. Rack locations are assigned for that branch.
                </p>
              </div>

              {!isEdit ? (
                <div>
                  <Label>Target physical branch *</Label>
                  <select
                    value={selectedBranch || ""}
                    onChange={(event) =>
                      setValue("branch", event.target.value, {
                        shouldDirty: true,
                        shouldTouch: true,
                        shouldValidate: true,
                      })
                    }
                    className="mt-2 h-11 w-full rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/80 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">Select a physical branch</option>
                    {physicalBranches.map((branch) => (
                      <option key={branch.id} value={String(branch.id)}>
                        {branch.branch_code || branch.tax_mode}
                        {branch.branch_name ? ` - ${branch.branch_name}` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    Only VAT and NON-VAT physical branches are available.
                    Suppliers, brands, categories and racks load for the selected branch.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
                  This product belongs to {physicalBranchLabel(selectedBranch)}.
                  Its source branch is preserved while editing.
                </div>
              )}
            </div>


            <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] p-4">
              <Label className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                <ImagePlus className="h-4 w-4 text-blue-500" /> Product image
              </Label>

              <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900">
                  {imagePreview ? (
                    <img
                      src={imagePreview}
                      alt="Product preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="px-3 text-center text-xs text-slate-500 dark:text-slate-500">
                      No image selected
                    </span>
                  )}
                </div>

                <div className="flex-1">
                  <Input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="cursor-pointer border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 file:mr-4 file:rounded-md file:border-0 file:bg-amber-400 file:text-slate-950 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-950 dark:text-white hover:file:bg-blue-700"
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null;

                      setImage(file);

                      if (file) {
                        setImagePreview(URL.createObjectURL(file));
                      }
                    }}
                  />

                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-500">
                    PNG, JPG or WebP. Recommended square image.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="lg:col-span-2">
                <Label>
                  Product name
                  <span className="ml-1 text-red-400">*</span>
                </Label>

                <Input
                  {...register("product_name", {
                    required: "Product name is required.",
                  })}
                  placeholder="Enter product name"
                  className="mt-2 h-11 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80"
                />

                {errors.product_name && (
                  <p className="mt-1.5 text-sm text-red-400">
                    {errors.product_name.message}
                  </p>
                )}
              </div>

              <div>
                <Label>
                  SKU
                  <span className="ml-1 text-red-400">*</span>
                </Label>

                <Input
                  {...register("sku", {
                    required: "SKU is required.",
                  })}
                  placeholder="e.g. LAP-ASUS-001"
                  className="mt-2 h-11 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80"
                />

                {errors.sku && (
                  <p className="mt-1.5 text-sm text-red-400">
                    {errors.sku.message}
                  </p>
                )}
              </div>

              <div>
                <Label>Barcode</Label>

                <Input
                  {...register("barcode")}
                  placeholder="Automatically generated as GHZ... if left empty"
                  className="mt-2 h-11 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80"
                />
                <p className="mt-1 text-xs text-slate-500">Leave blank to assign a unique GHZ barcode when saving. Download the scannable label from Product Details.</p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <div>
                <Label>
                  Brand
                  <span className="ml-1 text-red-400">*</span>
                </Label>

                <select
                  {...register("brand", {
                    required: "Brand is required.",
                  })}
                  className="mt-2 h-11 w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Select brand</option>

                  {brands.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.name}
                    </option>
                  ))}
                </select>

                {errors.brand && (
                  <p className="mt-1.5 text-sm text-red-400">
                    {errors.brand.message}
                  </p>
                )}
              </div>

              <div>
                <Label>
                  Category
                  <span className="ml-1 text-red-400">*</span>
                </Label>

                <select
                  {...register("category", {
                    required: "Category is required.",
                  })}
                  className="mt-2 h-11 w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Select category</option>

                  {categories.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.name}
                    </option>
                  ))}
                </select>

                {errors.category && (
                  <p className="mt-1.5 text-sm text-red-400">
                    {errors.category.message}
                  </p>
                )}
              </div>

              <div>
                <Label>Supplier</Label>

                <select
                  {...register("supplier")}
                  value={selectedSupplier == null ? "" : String(selectedSupplier)}
                  onChange={(event) => {
                    formSupplierDirtyRef.current = true;
                    setValue("supplier", event.target.value, {
                      shouldDirty: true,
                      shouldTouch: true,
                      shouldValidate: true,
                    });
                  }}
                  disabled={!selectedBranch}
                  className="mt-2 h-11 w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">{selectedBranch ? "No supplier" : "Choose a physical branch first"}</option>

                  {isEdit && selectedSupplier &&
                    !suppliers.some((item) => String(item.id) === String(selectedSupplier)) && (
                      <option value={String(selectedSupplier)}>
                        {product?.supplier_name || product?.supplier_detail?.supplier_name ||
                          `Saved supplier #${selectedSupplier}`}
                      </option>
                    )}
                  {suppliers.map((item) => (
                    <option key={item.resource_key || item.id} value={String(item.id)}>
                      {item.supplier_name || item.name || `Supplier #${item.id}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <div>
                <Label>Compatible models</Label>

                <Input
                  {...register("compatible_models")}
                  placeholder="e.g. Dell Latitude 5420"
                  className="mt-2 h-11 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80"
                />
              </div>

              <div>
                <Label>Condition</Label>

                <select
                  {...register("condition")}
                  className="mt-2 h-11 w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="NEW">New</option>
                  <option value="USED">Used</option>
                  <option value="REFURBISHED">Refurbished</option>
                </select>
              </div>

              <div>
                <Label>Unit</Label>

                <select
                  {...register("unit")}
                  className="mt-2 h-11 w-full rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="PCS">Pcs</option>
                  <option value="SET">Set</option>
                  <option value="BOX">Box</option>
                  <option value="PACK">Pack</option>
                  <option value="PAIR">Pair</option>
                </select>
              </div>
            </div>

            <div>
              <Label>Description</Label>

              <Textarea
                {...register("description")}
                placeholder="Product description, technical notes or compatibility information"
                className="mt-2 min-h-28 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80"
              />
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              <div>
                <Label>Warranty period</Label>

                <div className="relative mt-2">
                  <Input
                    type="number"
                    min="0"
                    {...register("warranty_period_days", {
                      valueAsNumber: true,
                    })}
                    className="h-11 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80 pr-14"
                  />

                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 dark:text-slate-500">
                    days
                  </span>
                </div>
              </div>

              <div>
                <Label>Reorder level</Label>

                <Input
                  type="number"
                  min="0"
                  {...register("reorder_level", {
                    valueAsNumber: true,
                  })}
                  className="mt-2 h-11 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-50 dark:bg-slate-900/80"
                />
              </div>

              <div>
                <Label>Tax treatment</Label>

                <select
                  {...register("tax_treatment")}
                  className="mt-2 h-11 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-sm dark:border-white/10 dark:bg-slate-900/80"
                  onChange={(event) => {
                    setValue("tax_treatment", event.target.value);
                    if (event.target.value !== "VAT") {
                      setValue("vat_inclusive", false);
                    }
                  }}
                >
                  <option value="VAT">VAT (5%)</option>
                  <option value="ZERO_VAT">Zero VAT (0%)</option>
                  <option value="NON_VAT">Non-VAT</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.025] px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    VAT inclusive
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-500">
                    Prices already include VAT.
                  </p>
                </div>

                <Switch
                  checked={
                    watch("tax_treatment") === "VAT" &&
                    Boolean(watch("vat_inclusive"))
                  }
                  disabled={watch("tax_treatment") !== "VAT"}
                  onCheckedChange={(value) => setValue("vat_inclusive", value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.025] px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Product variants
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-500">
                    Use attribute combinations.
                  </p>
                </div>

                <Switch
                  checked={Boolean(watch("has_variants"))}
                  onCheckedChange={(value) => {
                    setValue("has_variants", value);

                    if (
                      value &&
                      variants.length === 1 &&
                      variants[0].attributes.length === 0
                    ) {
                      setVariants([
                        {
                          ...variants[0],
                          attributes: [
                            {
                              name: "",
                              value: "",
                            },
                          ],
                        },
                      ]);
                    }
                  }}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.025] px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Active product
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-500">
                    Available across the system.
                  </p>
                </div>

                <Switch
                  checked={Boolean(watch("is_active"))}
                  onCheckedChange={(value) => setValue("is_active", value)}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-black/10 dark:border-white/10 dark:bg-slate-950/70">
          <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.025]">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
                {hasVariants
                  ? "Product variants"
                  : "Stock & pricing"}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {hasVariants
                  ? "Create attribute combinations such as RAM, color and storage."
                  : "Manage stock and pricing for this non-variant product."}
              </p>
            </div>

            {hasVariants ? (
              <Button
                type="button"
                variant="outline"
                onClick={addVariant}
                className="border-blue-500/30 bg-blue-500/5 text-blue-700 hover:bg-blue-500/10 hover:text-blue-800 dark:text-blue-200 dark:hover:text-blue-100"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add combination
              </Button>
            ) : null}
          </div>

          <div className="space-y-5 p-6">
            {(hasVariants ? variants : [variants[0] || emptyBaseStock]).map(
              (variant, variantIndex) => (
                <div
                  key={variant.id || variantIndex}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg shadow-slate-200/60 dark:border-white/10 dark:bg-gradient-to-br dark:from-slate-900/90 dark:to-slate-950 dark:shadow-black/10"
                >
                  {hasVariants ? (
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-white/10 dark:bg-white/[0.025]">
                      <div>
                        <p className="text-sm font-semibold text-slate-950 dark:text-white">
                          Variant {variantIndex + 1}
                        </p>
                        <p className="mt-0.5 max-w-xl break-words text-xs text-slate-500">
                          {(variant.attributes || []).filter((a) => a.name && a.value)
                            .map((a) => `${a.name}: ${a.value}`).join(" · ") || "Add configuration attributes"}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button type="button" size="sm" variant="ghost"
                          aria-label={`Duplicate variant ${variantIndex + 1}`}
                          title="Duplicate variant" onClick={() => duplicateVariant(variantIndex)}>
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost"
                          aria-label={`${collapsedVariants.includes(variantIndex) ? "Expand" : "Collapse"} variant ${variantIndex + 1}`}
                          onClick={() => toggleCollapsedVariant(variantIndex)}>
                          {collapsedVariants.includes(variantIndex) ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                        </Button>
                        <Button type="button" size="sm" variant="ghost"
                          aria-label={`Remove variant ${variantIndex + 1}`}
                          onClick={() => removeVariant(variantIndex)}
                          disabled={variants.length === 1 || Boolean(variant.id)}
                          title={variant.id ? "Saved variants require a separate stock-safe removal workflow" : "Remove new variant"}
                          className="text-red-500 hover:bg-red-500/10">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {(!hasVariants || !collapsedVariants.includes(variantIndex)) && (
                  <div className="space-y-5 p-5">
                    {hasVariants ? (
                      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/60 dark:shadow-none">
                        <div className="space-y-3">
                          {variant.attributes.map(
                            (attribute, attributeIndex) => (
                              <div
                                key={attributeIndex}
                                className="grid gap-3 md:grid-cols-[1fr_1fr_auto]"
                              >
                                <Input
                                  placeholder="Attribute, e.g. RAM"
                                  value={attribute.name}
                                  onChange={(event) =>
                                    updateAttribute(
                                      variantIndex,
                                      attributeIndex,
                                      "name",
                                      event.target.value,
                                    )
                                  }
                                  className="h-11 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/80"
                                />

                                <Input
                                  placeholder="Value, e.g. 16 GB"
                                  value={attribute.value}
                                  onChange={(event) =>
                                    updateAttribute(
                                      variantIndex,
                                      attributeIndex,
                                      "value",
                                      event.target.value,
                                    )
                                  }
                                  className="h-11 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/80"
                                />

                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() =>
                                    removeAttribute(
                                      variantIndex,
                                      attributeIndex,
                                    )
                                  }
                                  className="h-11 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            ),
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => addAttribute(variantIndex)}
                          className="mt-3 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.025]"
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          Add attribute
                        </Button>
                      </div>
                    ) : null}

                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Stock & pricing</h3>
                      <p className="mb-3 text-xs text-slate-500">Prices in AED. {isEdit ? "Current stock is read-only." : "Opening quantity is recorded when created."}</p>
                    </div>
                    <div className="grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-5">
                      <div className="min-w-0">
                        <Label className="flex h-6 items-center whitespace-nowrap text-sm font-medium text-emerald-700 dark:text-emerald-300">
                          {isEdit ? "Current quantity" : "Opening quantity"}
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          value={variant.initial_stock ?? 0}
                          readOnly
                          aria-label={isEdit ? "Current quantity (read-only)" : "Opening quantity (sum of rack quantities)"}
                          className="mt-2 h-11 w-full border-emerald-500/20 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
                        />
                      </div>

                      <div>
                        <Label className="flex h-6 items-center whitespace-nowrap text-sm">
                          Purchase price <span className="ml-1 text-xs font-normal text-slate-500">(optional)</span>
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={variant.purchase_price ?? ""}
                          onChange={(event) =>
                            updateVariant(
                              variantIndex,
                              "purchase_price",
                              event.target.value,
                            )
                          }
                          placeholder="0.00"
                          className="mt-2 h-11 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/80"
                        />
                      </div>

                      <div>
                        <Label className="flex h-6 items-center whitespace-nowrap text-sm">Retail price</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={variant.retail_price ?? 0}
                          onChange={(event) =>
                            updateVariant(
                              variantIndex,
                              "retail_price",
                              event.target.value,
                            )
                          }
                          className="mt-2 h-11 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/80"
                        />
                      </div>

                      <div>
                        <Label className="flex h-6 items-center whitespace-nowrap text-sm">Wholesale price</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={variant.wholesale_price ?? 0}
                          onChange={(event) =>
                            updateVariant(
                              variantIndex,
                              "wholesale_price",
                              event.target.value,
                            )
                          }
                          className="mt-2 h-11 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/80"
                        />
                      </div>

                      <div>
                        <Label className="flex h-6 items-center whitespace-nowrap text-sm">Minimum selling</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={variant.minimum_selling_price ?? 0}
                          onChange={(event) =>
                            updateVariant(
                              variantIndex,
                              "minimum_selling_price",
                              event.target.value,
                            )
                          }
                          className="mt-2 h-11 border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/80"
                        />
                      </div>


                    </div>

                    {/* One rack per row, each with its own opening quantity. */}
                    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-500/20 dark:bg-blue-500/[0.06]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Rack allocation</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {isEdit
                              ? "Allocate existing stock across racks. Editing rack quantities never changes total physical stock."
                              : "Add a rack, enter its quantity, then add another rack if needed. Total opening quantity is calculated automatically."}
                          </p>
                        </div>
                        <Button type="button" variant="outline" size="sm"
                          disabled={!selectedBranch}
                          onClick={() => {
                            setRackTargetVariantIndex(variantIndex);
                            setRackForm({ rack_code: "", rack_name: "" });
                            setShowRackForm(true);
                          }}>
                          <Plus className="mr-1 h-4 w-4" /> New rack
                        </Button>
                      </div>

                      {isEdit && (variant.warehouse_stocks || []).length > 0 && (
                        <div className="mt-4 rounded-lg border border-blue-200 bg-white p-3 dark:border-blue-500/20 dark:bg-slate-950/70">
                          <Label className="text-sm font-semibold">Warehouse stock row</Label>
                          <select
                            aria-label={`Warehouse for variant ${variantIndex + 1}`}
                            className="mt-2 h-11 w-full rounded-md border border-slate-200 bg-background px-3 text-sm dark:border-white/20"
                            value={String(variant.warehouse_stock_id ?? "")}
                            onChange={(event) => {
                              const stock = (variant.warehouse_stocks || []).find((entry) => String(entry.id) === event.target.value);
                              if (!stock) return;
                              const allocated = Object.fromEntries((product?.rack_allocations || [])
                                .filter((entry) => String(entry.stock_id) === String(stock.id))
                                .map((entry) => [String(entry.rack_id), Number(entry.quantity)]));
                              setVariants((current) => current.map((entry, index) => index !== variantIndex ? entry : {
                                ...entry,
                                warehouse_stock_id: stock.id,
                                initial_stock: Number(stock.current_stock || 0),
                                racks: Object.keys(allocated),
                                rack_quantities: allocated,
                                rack_allocation_dirty: false,
                              }));
                            }}
                          >
                            {(variant.warehouse_stocks || []).map((stock) => (
                              <option key={stock.id} value={String(stock.id)}>
                                {stock.warehouse || "Default warehouse"} — Stock #{stock.id} — {stock.current_stock} units
                              </option>
                            ))}
                          </select>
                          <p className="mt-2 text-xs text-muted-foreground">Only rack quantities belonging to the selected warehouse stock row will be changed. Other warehouses remain untouched.</p>
                        </div>
                      )}
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                          <div className="min-w-0 space-y-1.5">
                            <Label className="text-xs">Select rack to add</Label>
                            <Select value="" disabled={!selectedBranch || racksLoading || Boolean(racksError)}
                              onValueChange={(rackId) => {
                                if (!(variant.racks || []).map(String).includes(String(rackId))) {
                                  toggleVariantRack(variantIndex, rackId);
                                }
                              }}>
                              <SelectTrigger className="h-11 w-full bg-white dark:bg-slate-950/70">
                                <SelectValue placeholder={!selectedBranch ? "Select branch first" : racksLoading ? "Loading racks..." : "Choose an existing rack"}/>
                              </SelectTrigger>
                              <SelectContent>
                                {racks.filter((rack) => !(variant.racks || []).map(String).includes(String(rack.id)))
                                  .map((rack) => (
                                    <SelectItem key={rack.id} value={String(rack.id)}>
                                      {rack.rack_code}{rack.rack_name ? ` — ${rack.rack_name}` : ""}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="pb-2 text-xs text-muted-foreground">
                            {racks.length - (variant.racks || []).length} available rack(s)
                          </div>
                        </div>

                      {isEdit && (() => {
                        const physical = Number(variant.initial_stock || 0);
                        const allocated = (variant.racks || []).reduce((sum, rackId) =>
                          sum + Number((variant.rack_quantities || {})[String(rackId)] || 0), 0);
                        if (allocated <= physical) return null;
                        return (
                          <div role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
                            <p className="font-semibold">Rack allocation needs correction</p>
                            <p className="mt-1">This warehouse stock row has {physical} physical units but {allocated} units allocated to racks. The excess {allocated - physical} units cannot be moved to another rack until the physical stock balance is corrected.</p>
                            <p className="mt-2">To choose the correct rack, use the rack selector beside its name below. If the warehouse balance should be higher, use <strong>Correct Initial Quantity</strong> (when eligible) or the standard Stock Adjustment workflow. Otherwise, clear the invalid allocation and enter quantities that fit this warehouse.</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button type="button" variant="outline" size="sm"
                                onClick={() => document.getElementById("correct-initial-quantity")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                                Check physical stock
                              </Button>
                              <Button type="button" variant="outline" size="sm"
                                onClick={() => clearVariantRackAllocations(variantIndex)}>
                                Clear invalid rack allocations
                              </Button>
                            </div>
                          </div>
                        );
                      })()}
                      <div className="mt-4 overflow-hidden rounded-lg border bg-white dark:bg-slate-950/60">
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(210px,240px)_36px] items-center gap-3 border-b bg-slate-50 px-3 py-2 text-xs font-semibold text-muted-foreground dark:bg-slate-900/80">
                          <span>Rack</span><span className="text-right">Quantity</span><span />
                        </div>
                        {(variant.racks || []).length ? (variant.racks || []).map((rackId) => {
                           const rack = racks.find((item) => String(item.id) === String(rackId)) ||
                             (variant.rack_details || []).find((item) => rackIdOf(item) === String(rackId));
                          return (
                            <div key={rackId} className="grid grid-cols-[minmax(0,1fr)_minmax(210px,240px)_36px] items-center gap-3 border-b px-3 py-2 last:border-b-0">
                              <div className="min-w-0 space-y-1">
                                <span className="block truncate text-sm font-medium" title={rack?.rack_name || rack?.rack_code || String(rackId)}>
                                  {rack?.rack_code || `Rack #${rackId}`}{rack?.rack_name ? ` — ${rack.rack_name}` : ""}
                                </span>
                                {isEdit && (
                                  <select
                                    aria-label={`Move allocation from ${rack?.rack_code || `rack ${rackId}`} to another rack`}
                                    className="h-8 max-w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-white/20 dark:bg-slate-950 dark:text-slate-200"
                                    value={String(rackId)}
                                    onChange={(event) => reassignVariantRack(variantIndex, rackId, event.target.value)}
                                  >
                                    <option value={String(rackId)}>Current rack</option>
                                    {racks.filter((candidate) => !(variant.racks || []).map(String).includes(String(candidate.id)))
                                      .map((candidate) => (
                                        <option key={candidate.id} value={String(candidate.id)}>
                                          Move to {candidate.rack_code}{candidate.rack_name ? ` — ${candidate.rack_name}` : ""}
                                        </option>
                                      ))}
                                  </select>
                                )}
                              </div>
                              {isEdit ? (
                                <Input type="number" min="0" step="1" className="h-10 w-full text-right tabular-nums"
                                  aria-label={`Allocated quantity in ${rack?.rack_code || `rack ${rackId}`}`}
                                  value={(variant.rack_quantities || {})[String(rackId)] ?? 0}
                                  onChange={(event) => setRackOpeningQuantity(variantIndex, rackId, event.target.value)} />
                              ) : (
                                <Input type="number" min="0" step="1" className="h-10 w-full text-right tabular-nums"
                                  aria-label={`Opening quantity for ${rack?.rack_code || `rack ${rackId}`}`}
                                  value={(variant.rack_quantities || {})[String(rackId)] ?? ""}
                                  placeholder="0"
                                  onChange={(event) => setRackOpeningQuantity(variantIndex, rackId, event.target.value)} />
                              )}
                              {(
                                <Button type="button" size="icon" variant="ghost" className="h-9 w-9 text-red-500"
                                  aria-label={`Remove ${rack?.rack_code || `rack ${rackId}`}`}
                                  onClick={() => toggleVariantRack(variantIndex, rackId)}>
                                  <X className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          );
                        }) : (
                          <p className="px-3 py-4 text-sm text-muted-foreground">No rack added. Select a rack above.</p>
                        )}
                      </div>
                      {isEdit && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-100/60 px-3 py-2 text-sm dark:bg-blue-500/10">
                          <span className="font-medium">Physical stock: {Number(variant.initial_stock || 0)} units</span>
                          <span className="tabular-nums">Allocated: {(variant.racks || []).reduce((sum, rackId) => sum + Number((variant.rack_quantities || {})[String(rackId)] || 0), 0)} · Unallocated: {Math.max(0, Number(variant.initial_stock || 0) - (variant.racks || []).reduce((sum, rackId) => sum + Number((variant.rack_quantities || {})[String(rackId)] || 0), 0))}{(variant.racks || []).reduce((sum, rackId) => sum + Number((variant.rack_quantities || {})[String(rackId)] || 0), 0) > Number(variant.initial_stock || 0) ? " · OVER-ALLOCATED" : ""}</span>
                        </div>
                      )}
                      {!isEdit && (
                        <div className="mt-3 flex items-center justify-between rounded-lg bg-blue-100/60 px-3 py-2 text-sm dark:bg-blue-500/10">
                          <span className="font-medium">Total opening quantity</span>
                          <span className="font-semibold tabular-nums">{Number(variant.initial_stock || 0)} units</span>
                        </div>
                      )}
                      {racksError && <p className="mt-2 text-xs text-red-500">Unable to load racks for this branch.</p>}
                    </div>
                  </div>
                  )}
                </div>
              ),
            )}
          </div>
        </section>

        {isEdit && (
          <section id="correct-initial-quantity" className="scroll-mt-24 overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-500/20 dark:bg-slate-950/70">
            <div className="border-b border-amber-100 bg-amber-50 px-6 py-4 dark:border-amber-500/20 dark:bg-amber-500/5">
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Correct Initial Quantity</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Available only before any purchase or other stock activity. Each correction updates one warehouse stock row and is recorded in the stock movement ledger.
              </p>
            </div>
            <div className="space-y-3 p-6">
              {initialQtyLoading ? <p className="text-sm text-muted-foreground">Checking stock history...</p> : null}
              {initialQtyInfo && !initialQtyInfo.eligible ? (
                <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  Initial quantity edits are locked: {initialQtyInfo.reason || "A later stock transaction exists."} Use Stock Adjustments instead.
                </p>
              ) : null}
              {initialQtyInfo?.eligible && !(initialQtyInfo.stocks || []).length ? (
                <p className="text-sm text-muted-foreground">No warehouse stock row exists yet. Create stock through the standard Stock Adjustment workflow.</p>
              ) : null}
              {initialQtyInfo?.eligible && (initialQtyInfo.stocks || []).map((stock) => {
                const variant = (product?.variants || []).find((item) => String(item.id) === String(stock.variant_id));
                const variantLabel = stock.variant_id == null ? "Base product" : Object.entries(variant?.attributes || {}).map(([key, value]) => `${key}: ${value}`).join(" · ") || `Variant #${stock.variant_id}`;
                const minimum = Math.max(Number(stock.reserved_stock || 0), Number(stock.damaged_stock || 0), Number(stock.allocated_stock || 0));
                const value = initialQtyDrafts[String(stock.stock_id)] ?? String(stock.current_stock);
                return (
                  <div key={stock.stock_id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-end sm:justify-between dark:border-white/10">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{variantLabel}</p>
                      <p className="text-xs text-muted-foreground">{stock.warehouse || "Default warehouse"} · Stock #{stock.stock_id}</p>
                      <p className="text-xs text-muted-foreground">Current: {stock.current_stock} · Allocated: {stock.allocated_stock} · Minimum allowed: {minimum}</p>
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`initial-quantity-${stock.stock_id}`} className="text-xs">Initial quantity</Label>
                        <Input id={`initial-quantity-${stock.stock_id}`} type="number" step="1" min={minimum}
                          className="w-28 text-right" value={value}
                          onChange={(event) => setInitialQtyDrafts((current) => ({ ...current, [String(stock.stock_id)]: event.target.value }))} />
                      </div>
                      <Button type="button" variant="outline" disabled={initialQtySaving != null || isSubmitting || String(value) === String(stock.current_stock)}
                        onClick={() => saveInitialQuantity(stock)}>
                        {initialQtySaving === stock.stock_id ? "Saving..." : "Update Qty"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {showRackForm && (
          <Dialog
            open={showRackForm}
            onOpenChange={(open) => {
              setShowRackForm(open);
              if (!open) {
                setRackTargetVariantIndex(null);
                setRackForm({ rack_code: "", rack_name: "" });
              }
            }}
          >
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Add New Rack</DialogTitle>
                <DialogDescription>
                  Create a rack for the selected branch. It will be assigned
                  automatically to this variant.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-2 sm:grid-cols-2">
                <div>
                  <Label>Rack Code *</Label>
                  <Input
                    className="mt-2"
                    value={rackForm.rack_code}
                    onChange={(event) =>
                      setRackForm((current) => ({
                        ...current,
                        rack_code: event.target.value,
                      }))
                    }
                    placeholder="e.g. RACK-A01"
                    autoFocus
                  />
                </div>

                <div>
                  <Label>Rack Name</Label>
                  <Input
                    className="mt-2"
                    value={rackForm.rack_name}
                    onChange={(event) =>
                      setRackForm((current) => ({
                        ...current,
                        rack_name: event.target.value,
                      }))
                    }
                    placeholder="Optional rack name"
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRackForm(false)}
                  disabled={rackSaving}
                >
                  Cancel
                </Button>
                <Button type="button" onClick={addRack} disabled={rackSaving}>
                  {rackSaving ? "Saving..." : "Add Rack"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}

        <div className="sticky bottom-4 z-20 flex flex-col-reverse gap-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/90 p-4 shadow-2xl shadow-black/30 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate(!isEdit ? returnTo : "/inventory/products")}
            disabled={isSubmitting}
            className="sm:min-w-28"
          >
            Cancel
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="min-w-44 rounded-xl bg-amber-400 font-bold text-slate-950 shadow-lg hover:bg-amber-300"
          >
            {isSubmitting ? (
              <>
                <Save className="mr-2 h-4 w-4 animate-pulse" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {isEdit ? "Save changes" : "Create product"}
              </>
            )}
          </Button>
        </div>
      </form>

      <Dialog open={stockConfirmOpen} onOpenChange={setStockConfirmOpen}>
        <DialogContent className="border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirm stock update</DialogTitle>
            <DialogDescription>
              This will change real branch stock and create a stock-movement
              audit entry with your user account and the current time.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {pendingStockChanges.map((change) => (
              <div
                key={change.label}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.025] p-4"
              >
                <div>
                  <p className="font-medium text-slate-950 dark:text-white">
                    {change.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-500">
                    {change.before} → {change.after}
                  </p>
                </div>
                <span
                  className={
                    change.difference > 0
                      ? "font-mono font-semibold text-emerald-400"
                      : "font-mono font-semibold text-red-400"
                  }
                >
                  {change.difference > 0 ? "+" : ""}
                  {change.difference}
                </span>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setStockConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={confirmProductStockUpdate}
              className="bg-amber-400 text-slate-950 hover:bg-amber-300"
            >
              Confirm and update stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

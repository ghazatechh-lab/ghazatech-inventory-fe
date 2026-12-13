import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, ArrowLeft, Plus, Boxes, RefreshCcw, Search, X } from "lucide-react";
import { toast } from "sonner";
import api, { unwrap, getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import { useDebouncedValue } from "@/hooks/useDebounce";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const endpoint = "/rack-allocations/transfer/";
const selectClass = "mt-2 h-11 w-full rounded-md border border-slate-200 bg-background px-3 text-sm dark:border-white/10";
const panelClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-950/70";
const rackLabel = (rack) => `${rack.rack_code}${rack.rack_name ? ` — ${rack.rack_name}` : ""}`;
const branchConfig = (branch, params = {}) => ({ params: { branch, ...params }, headers: { "X-Branch-ID": String(branch) }, skipGlobalErrorToast: true });

export default function RackTransferPage() {
  const { branchId } = useActiveBranchFilter();
  const { user } = useAuth();
  return <RackTransferRegister key={String(branchId)} activeBranchId={branchId} canCreate={hasPermission(user, "inventory.rack_transfers.create")} />;
}

function RackTransferRegister({ activeBranchId, canCreate }) {
  const [creating, setCreating] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState(null);
  const debounced = useDebouncedValue(search, 300);
  const branchesQuery = useQuery({
    queryKey: ["rack-transfer", "branches", activeBranchId],
    queryFn: async () => unwrap(await api.get(endpoint, { skipGlobalErrorToast: true })),
  });
  const branches = branchesQuery.data?.branches || [];
  const physical = branches.find(b => String(b.id) === String(activeBranchId));
  const scope = physical?.id;
  const history = useQuery({
    queryKey: ["rack-transfer", "history", activeBranchId, scope, debounced, page],
    enabled: branchesQuery.isSuccess && !creating,
    queryFn: async () => unwrap(await api.get(endpoint, { params: { history: 1, history_branch: scope, search: debounced || undefined, page, page_size: 12 }, skipGlobalErrorToast: true })),
  });
  if (creating && canCreate) return <RackTransferWorkspace activeBranchId={activeBranchId} canCreate={canCreate} onBack={() => { setCreating(false); setPage(1); setSelected(null); }} />;
  const data = history.data;
  const rows = data?.results || [];
  const loading = branchesQuery.isLoading || history.isLoading;
  const error = branchesQuery.error || history.error;
  const formatDate = value => value ? new Date(value).toLocaleString() : "—";
  const gold = "bg-amber-400 !text-slate-950 hover:bg-amber-300 font-semibold";
  return <div className="w-full space-y-6 pb-10">
    <section className="rounded-3xl border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] px-6 py-6 text-white shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/10 text-amber-300"><ArrowLeftRight className="h-7 w-7" /></div><div><p className="text-xs font-bold uppercase tracking-[0.18em] !text-sky-200">Inventory logistics</p><h1 className="mt-1 text-2xl font-extrabold !text-white sm:text-3xl">Rack Transfers</h1><p className="mt-2 text-sm !text-slate-100">Review completed rack movements and transfer stock within a physical branch.</p></div></div>
        <div className="flex flex-wrap gap-2"><Button type="button" className={gold} disabled={history.isFetching || branchesQuery.isFetching} onClick={() => { branchesQuery.refetch(); if (branchesQuery.isSuccess) history.refetch(); }}><RefreshCcw className="mr-2 h-4 w-4" />Refresh</Button>{canCreate && <Button type="button" className={gold} onClick={() => setCreating(true)}><Plus className="mr-2 h-4 w-4" />New Transfer</Button>}</div>
      </div>
    </section>
    <div className="grid gap-4 sm:grid-cols-3">{[["Completed transfers", data?.count], ["Units moved", data?.total_quantity], ["Branches involved", data?.branch_count]].map(([label, value]) => <section key={label} className={panelClass}><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">Matching current filters</p></section>)}</div>
    <section className={panelClass}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Transfer Register</h2><p className="mt-1 text-xs text-muted-foreground">{physical ? physical.branch_name : "Accessible physical branches"}</p></div><div className="relative w-full sm:w-80"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" aria-label="Search transfers" placeholder="Search product, rack, branch or user…" value={search} onChange={e => { setSearch(e.target.value); setPage(1); setSelected(null); }}/></div></div>
      {error ? <div role="alert" className="rounded-lg border p-4 text-sm text-red-600">{getApiErrorMessage(error, "Unable to load rack transfer history.")}</div> : <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-xs text-muted-foreground dark:bg-white/5"><tr>{["Transfer #", "Product", "Branch", "From rack", "To rack", "Qty", "Performed by", "Date", "Status", "Actions"].map(label => <th key={label} className="whitespace-nowrap px-3 py-3 font-semibold">{label}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">Loading transfers…</td></tr> : rows.length ? rows.map(row => <tr key={row.id} className="border-t"><td className="px-3 py-3 font-semibold">{row.reference}</td><td className="px-3 py-3"><p className="font-medium">{row.product_name || `Product #${row.product_id ?? "—"}`}</p><p className="text-xs text-muted-foreground">{row.sku || row.description}</p></td><td className="px-3 py-3">{row.branch_code}</td><td className="px-3 py-3">{row.source}</td><td className="px-3 py-3">{row.destination}</td><td className="px-3 py-3 font-semibold tabular-nums">{row.quantity}</td><td className="px-3 py-3">{row.actor}</td><td className="px-3 py-3 whitespace-nowrap">{formatDate(row.created_at)}</td><td className="px-3 py-3"><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Completed</span></td><td className="px-3 py-3"><Button type="button" variant="outline" size="sm" onClick={() => setSelected(row)}>View</Button></td></tr>) : <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">No rack transfers recorded.</td></tr>}</tbody></table></div>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"><span>{data?.count ?? 0} matching transfers</span><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page <= 1 || history.isFetching} onClick={() => { setPage(n => n-1); setSelected(null); }}>Previous</Button><span>Page {page}</span><Button variant="outline" size="sm" disabled={!data?.has_next || history.isFetching} onClick={() => { setPage(n => n+1); setSelected(null); }}>Next</Button></div></div>
    </section>
    {selected && <section className={panelClass}><div className="flex items-center justify-between gap-3"><h2 className="font-bold">Transfer details · {selected.reference}</h2><Button variant="ghost" size="sm" onClick={() => setSelected(null)}><X className="h-4 w-4"/>Close</Button></div><p className="mt-2 text-sm">{selected.description}</p><div className="mt-4 grid gap-3 sm:grid-cols-3">{[["Source balance", `${selected.source_before ?? "—"} → ${selected.source_after ?? "—"}`], ["Destination balance", `${selected.destination_before ?? "—"} → ${selected.destination_after ?? "—"}`], ["Physical stock", selected.physical_quantity ?? "—"], ["Warehouse", selected.warehouse || "—"], ["Performed by", selected.actor], ["Date", formatDate(selected.created_at)]].map(([label,value]) => <div key={label} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div></section>}
  </div>;
}

function RackTransferWorkspace({ activeBranchId, canCreate, onBack }) {
  const queryClient = useQueryClient();
  const [manualBranch, setManualBranch] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [productLabel, setProductLabel] = React.useState("");
  const [productOpen, setProductOpen] = React.useState(false);
  const productPickerRef = React.useRef(null);
  const productInputRef = React.useRef(null);
  React.useEffect(() => {
    const closeOutside = (event) => {
      if (!productPickerRef.current?.contains(event.target)) setProductOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    return () => document.removeEventListener("mousedown", closeOutside);
  }, []);
  const [productId, setProductId] = React.useState("");
  const [stockId, setStockId] = React.useState("");
  const [sourceId, setSourceId] = React.useState("");
  const [destinationId, setDestinationId] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [confirmation, setConfirmation] = React.useState(null);
  const [receipt, setReceipt] = React.useState(null);
  const debouncedSearch = useDebouncedValue(search, 300);

  const branchesQuery = useQuery({
    queryKey: ["rack-transfer", "branches", activeBranchId],
    queryFn: async () => unwrap(await api.get(endpoint, { skipGlobalErrorToast: true })),
  });
  const branches = branchesQuery.data?.branches || [];
  const activePhysical = branches.find((item) => String(item.id) === String(activeBranchId));
  const branch = branches.some((item) => String(item.id) === manualBranch) ? manualBranch : String(activePhysical?.id || "");
  const productsQuery = useQuery({
    queryKey: ["rack-transfer", "products", branch, debouncedSearch, page],
    enabled: Boolean(branch && productOpen),
    queryFn: async () => unwrap(await api.get(endpoint, branchConfig(branch, { search: debouncedSearch, page }))),
  });
  const detailsQuery = useQuery({
    queryKey: ["rack-transfer", "details", branch, productId],
    enabled: Boolean(branch && productId),
    queryFn: async () => unwrap(await api.get(endpoint, branchConfig(branch, { product: productId }))),
    staleTime: 0,
  });
  const details = detailsQuery.data;
  const stock = details?.stocks?.find((item) => String(item.id) === stockId) || (details?.stocks?.length === 1 ? details.stocks[0] : null);
  const allocations = stock?.allocations || [];
  const sourceChoices = [
    ...allocations.map((rack) => ({ ...rack, id: String(rack.rack_id), label: `${rackLabel(rack)}${rack.is_active === false ? " (Inactive)" : ""}` })),
    ...(stock?.unallocated_quantity > 0 ? [{ id: "unallocated", label: "Unallocated stock", quantity: stock.unallocated_quantity, available_quantity: stock.unallocated_available }] : []),
  ];
  const source = sourceChoices.find((item) => item.id === sourceId);
  const destination = (details?.racks || []).find((item) => String(item.id) === destinationId && String(item.id) !== sourceId);
  const destinationBalance = allocations.find((item) => String(item.rack_id) === destinationId)?.quantity || 0;
  const amount = Number(quantity);
  const valid = Boolean(canCreate && stock && source && destination && !stock.allocation_invalid &&
    Number.isSafeInteger(amount) && amount > 0 && amount <= Number(source.available_quantity));

  const clearLocations = () => { setSourceId(""); setDestinationId(""); setQuantity(""); setConfirmation(null); };
  const clearProduct = () => { setProductId(""); setProductLabel(""); setStockId(""); clearLocations(); setReceipt(null); };
  const mutation = useMutation({
    mutationFn: async ({ sourceLabel, destinationLabel, ...payload }) =>
      unwrap(await api.post(endpoint, payload, branchConfig(payload.branch))),
    onSuccess: async (result, payload) => {
      setReceipt({ ...result, sourceLabel: payload.sourceLabel, destinationLabel: payload.destinationLabel });
      clearLocations();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rack-transfer", "details", String(payload.branch), String(payload.product)] }),
        queryClient.invalidateQueries({ queryKey: ["product"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["stocks"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-overview"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-overview-v2"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-adjustment-options"] }),
        queryClient.invalidateQueries({ queryKey: ["rack-allocations"] }),
      ]);
      await queryClient.invalidateQueries({ queryKey: ["rack-transfer", "history"] });
      toast.success("Rack transfer completed. Physical stock is unchanged.");
      onBack();
    },
    onError: (error) => {
      setConfirmation(null);
      toast.error(getApiErrorMessage(error, "Unable to transfer stock. Refresh the balances and try again."));
      detailsQuery.refetch();
    },
  });
  const busy = mutation.isPending;
  const review = () => {
    if (!valid || busy || detailsQuery.isFetching) return;
    setConfirmation({ branch: Number(branch), product: Number(productId), stock_id: stock.id,
      source_rack_id: sourceId === "unallocated" ? null : Number(sourceId), destination_rack_id: Number(destinationId),
      quantity: amount, expected_source_quantity: Number(source.quantity), expected_destination_quantity: Number(destinationBalance),
      sourceLabel: source.label, destinationLabel: rackLabel(destination) });
  };

  return (
    <div className="w-full space-y-6 pb-10">
      <section className="overflow-hidden rounded-3xl border border-slate-200/20 bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] px-6 py-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-300/10 text-amber-300"><ArrowLeftRight className="h-7 w-7" /></div>
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] !text-sky-200">Inventory / Transfers</p>
              <h1 className="mt-1 text-2xl font-extrabold !text-white sm:text-3xl">Rack Transfer</h1>
              <p className="mt-2 max-w-2xl text-sm !text-slate-100">Move existing stock between racks in the same physical branch and warehouse.</p>
            </div>
          </div>
          <Button type="button" disabled={busy} onClick={onBack} className="bg-amber-400 !text-slate-950 hover:bg-amber-300"><ArrowLeft className="mr-2 h-4 w-4" />Back to transfers</Button>
        </div>
      </section>
      {!canCreate && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">You have view access only. Transfer creation permission is required to move stock.</p>}
      <section className={panelClass}>
        <h2 className="text-lg font-bold">Select stock</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div><Label htmlFor="rack-transfer-branch">Physical branch</Label>
            <select id="rack-transfer-branch" className={selectClass} value={branch} disabled={busy || branchesQuery.isLoading} onChange={(event) => { setManualBranch(event.target.value); setPage(1); setSearch(""); setProductOpen(false); clearProduct(); }}>
              <option value="" disabled>Select VAT or NON-VAT branch</option>
              {branches.map((item) => <option key={item.id} value={String(item.id)}>{item.branch_code} — {item.branch_name}</option>)}
            </select>
            {branchesQuery.isError && <p className="mt-2 text-sm text-red-600">{getApiErrorMessage(branchesQuery.error, "Unable to load branches.")}</p>}
            {!branch && !branchesQuery.isLoading && !branchesQuery.isError && <p className="mt-2 text-xs text-muted-foreground">Choose a physical branch. Consolidated inventory is read-only.</p>}
          </div>
          <div ref={productPickerRef} className="relative min-w-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setProductOpen(false); }} onKeyDown={(event) => { if (event.key === "Escape") { setProductOpen(false); productInputRef.current?.focus(); setProductOpen(false); } }}>
            <Label htmlFor="rack-transfer-product">Product</Label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input ref={productInputRef} id="rack-transfer-product" className="h-11 pl-9 pr-10" autoComplete="off"
                value={productId ? productLabel : search} disabled={!branch || busy}
                placeholder={branch ? "Search and select product" : "Select a physical branch first"}
                aria-expanded={productOpen && !busy && Boolean(branch)} aria-controls="rack-transfer-product-results"
                onFocus={() => setProductOpen(true)} onClick={() => setProductOpen(true)}
                onChange={(event) => { clearProduct(); setSearch(event.target.value); setPage(1); setProductOpen(true); }} />
              {(productId || search) && <button type="button" aria-label="Clear product" disabled={busy} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent" onClick={() => { clearProduct(); setSearch(""); setPage(1); productInputRef.current?.focus(); setProductOpen(true); }}><X className="h-4 w-4" /></button>}
            </div>
            {productOpen && branch && !busy && <div id="rack-transfer-product-results" className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg">
              <div className="max-h-64 overflow-y-auto p-1">
                {productsQuery.isFetching || search !== debouncedSearch ? <p className="px-3 py-4 text-center text-sm text-muted-foreground">Loading products…</p> : productsQuery.isError ? <p className="px-3 py-4 text-sm text-red-600">{getApiErrorMessage(productsQuery.error, "Unable to load products.")}</p> : (productsQuery.data?.products || []).length ? (productsQuery.data.products).map((item) => <button type="button" key={item.id} onMouseDown={(event) => event.preventDefault()} onClick={() => { setProductId(String(item.id)); setProductLabel(`${item.product_name} — ${item.sku}`); setStockId(""); clearLocations(); setReceipt(null); setProductOpen(false); }} className={`flex w-full flex-col rounded-sm px-3 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent ${String(item.id) === productId ? "bg-accent" : ""}`}><span className="font-medium">{item.product_name}</span><span className="text-xs text-muted-foreground">{item.sku}</span></button>) : <p className="px-3 py-4 text-center text-sm text-muted-foreground">No matching products.</p>}
              </div>
              {(page > 1 || productsQuery.data?.has_next) && <div className="flex items-center justify-between gap-2 border-t p-2 text-xs text-muted-foreground">
                <Button type="button" size="sm" variant="outline" disabled={page <= 1 || productsQuery.isFetching || search !== debouncedSearch} onClick={() => setPage((n) => n - 1)}>Previous</Button><span>Page {page}</span>
                <Button type="button" size="sm" variant="outline" disabled={!productsQuery.data?.has_next || productsQuery.isFetching || search !== debouncedSearch} onClick={() => setPage((n) => n + 1)}>Next</Button>
              </div>}
            </div>}
          </div>
          <div><Label htmlFor="rack-transfer-stock">Variant / warehouse</Label>
            <select id="rack-transfer-stock" className={selectClass} value={stock ? String(stock.id) : ""} disabled={busy || !details || detailsQuery.isFetching} onChange={(event) => { setStockId(event.target.value); clearLocations(); setReceipt(null); }}>
              <option value="">{detailsQuery.isFetching ? "Loading stock…" : "Select warehouse stock row"}</option>
              {(details?.stocks || []).map((item) => <option key={item.id} value={String(item.id)}>{item.variant_label} · {item.warehouse || "Default warehouse"} · {item.physical_quantity} units</option>)}
            </select>
            {detailsQuery.isError && <p className="mt-2 text-sm text-red-600">{getApiErrorMessage(detailsQuery.error, "Unable to load stock.")}</p>}
            {details && !details.stocks?.length && <p className="mt-2 text-xs text-muted-foreground">This product has no warehouse stock row.</p>}
          </div>
        </div>
      </section>
      {stock && <>
        <section className={panelClass}>
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-bold"><Boxes className="h-5 w-5" /> Current rack balances</h2>
            <Button variant="outline" size="sm" disabled={busy || detailsQuery.isFetching} onClick={() => detailsQuery.refetch()}><RefreshCcw className="mr-2 h-4 w-4" /> Refresh</Button></div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Physical stock", stock.physical_quantity], ["Allocated", stock.allocated_quantity], ["Unallocated", stock.unallocated_quantity], ["Reserved / damaged", `${stock.reserved_quantity} / ${stock.damaged_quantity}`]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p></div>)}
          </div>
          {stock.allocation_invalid && <p role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Existing allocations do not match physical stock or branch. Reconcile the stock before transferring.</p>}
          <div className="mt-4 overflow-x-auto rounded-lg border dark:border-white/10"><table className="w-full min-w-[350px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-muted-foreground dark:bg-white/5"><tr><th className="px-3 py-2 font-semibold">Rack</th><th className="px-3 py-2 text-right font-semibold">Allocated Qty</th><th className="px-3 py-2 text-right font-semibold">Available Qty</th></tr></thead>
            <tbody>{sourceChoices.length ? sourceChoices.map((item) => <tr key={item.id} className="border-t dark:border-white/10"><td className="px-3 py-2 font-medium">{item.label}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td><td className="px-3 py-2 text-right font-semibold tabular-nums">{item.available_quantity}</td></tr>) : <tr><td colSpan={3} className="p-4 text-center text-muted-foreground">No stock is available for transfer.</td></tr>}</tbody>
          </table></div>
          <p className="mt-3 text-xs text-muted-foreground">Available Qty is a conservative transfer limit. Reserved and damaged units are withheld because their exact rack is not recorded. Do not add these per-rack limits together.</p>
        </section>
        <section className={panelClass}>
          <h2 className="text-lg font-bold">Move stock</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div><Label htmlFor="rack-transfer-source">From rack</Label><select id="rack-transfer-source" className={selectClass} value={sourceId} disabled={busy || !canCreate || stock.allocation_invalid} onChange={(event) => { setSourceId(event.target.value); setDestinationId(""); setQuantity(""); }}>
              <option value="">Select source</option>{sourceChoices.map((item) => <option key={item.id} value={item.id} disabled={item.available_quantity <= 0}>{item.label} · {item.available_quantity} available</option>)}
            </select></div>
            <div><Label htmlFor="rack-transfer-destination">To rack</Label><select id="rack-transfer-destination" className={selectClass} value={destinationId} disabled={busy || !canCreate || !source} onChange={(event) => setDestinationId(event.target.value)}>
              <option value="">Select destination</option>{(details?.racks || []).filter((item) => String(item.id) !== sourceId).map((item) => <option key={item.id} value={String(item.id)}>{rackLabel(item)}</option>)}
            </select></div>
            <div><Label htmlFor="rack-transfer-quantity">Quantity to transfer</Label><Input id="rack-transfer-quantity" className="mt-2 h-11" type="number" min="1" step="1" max={source?.available_quantity || undefined} value={quantity} disabled={busy || !canCreate || !source} onChange={(event) => setQuantity(event.target.value)} placeholder="0" />
              {source && <p className="mt-1 text-xs text-muted-foreground">Maximum: {source.available_quantity} units</p>}</div>
          </div>
          {valid && <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">{source.label}: <strong>{source.quantity} → {source.quantity - amount}</strong> · {rackLabel(destination)}: <strong>{destinationBalance} → {destinationBalance + amount}</strong> · Physical stock remains <strong>{stock.physical_quantity}</strong>.</div>}
          <div className="mt-5 flex justify-end"><Button type="button" disabled={!valid || busy || detailsQuery.isFetching || detailsQuery.isError} onClick={review}><ArrowLeftRight className="mr-2 h-4 w-4" />{busy ? "Transferring…" : "Transfer stock"}</Button></div>
        </section>
      </>}
      {receipt && <section role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"><strong>Transfer completed.</strong> {receipt.quantity} units moved from {receipt.sourceLabel} to {receipt.destinationLabel}. Physical stock remains {receipt.physical_quantity}.</section>}
      <ConfirmDialog open={Boolean(confirmation)} onOpenChange={(open) => { if (!open) setConfirmation(null); }} title="Confirm rack transfer" description={confirmation ? `Move ${confirmation.quantity} unit(s) from ${confirmation.sourceLabel} to ${confirmation.destinationLabel}? Physical stock and valuation will not change.` : ""} confirmLabel="Confirm transfer" onConfirm={() => { if (confirmation && !busy) { mutation.mutate(confirmation); setConfirmation(null); } }} />
    </div>
  );
}

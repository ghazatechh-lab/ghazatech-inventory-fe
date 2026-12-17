import React from "react";
import { ScanBarcode, Package, Warehouse, Search, RotateCcw } from "lucide-react";
import api, { unwrap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import CameraBarcodeScanner from "@/components/common/CameraBarcodeScanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import "@/styles/barcode-scanner-responsive.css";

const format = value => Number(value ?? 0).toLocaleString();
const Card = ({ product }) => {
  const inStock = product.available_quantity > 0;
  const [imageFailed, setImageFailed] = React.useState(false);
  return (
    <article className="barcode-scanner-card space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words text-sm font-semibold text-muted-foreground">{product.branch_name} · {product.branch_code}</span>
        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Product found</span>
      </div>
      <div className="barcode-scanner-details">
        <div className="barcode-scanner-product flex min-w-0 items-start gap-3">
          <div className="flex h-16 w-16 shrink-0 sm:h-24 sm:w-24 items-center justify-center overflow-hidden rounded-xl border border-border bg-white">
            {product.image_url && !imageFailed ? <img src={product.image_url} alt={product.product_name} className="h-full w-full object-contain" onError={() => setImageFailed(true)} /> : <Package className="h-8 w-8 text-slate-400" />}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="break-words text-lg font-bold leading-snug">{product.product_name}</h2>
            <p className="break-words text-sm">Part No: {product.part_numbers?.join(", ") || "Not recorded"}</p>
            <p className="break-all text-sm">SKU: {product.sku}</p>
            <p className="text-xs font-medium uppercase text-muted-foreground">{product.condition}{product.qualities?.length ? " · " + product.qualities.join(", ") : ""}</p>
            {!product.qualities?.length && <p className="text-xs text-muted-foreground">Quality: Not recorded</p>}
            {!product.is_active && <p className="text-xs font-semibold text-amber-600">Inactive product</p>}
          </div>
        </div>
        <section className="barcode-scanner-stock min-w-0 rounded-xl border border-border p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Available quantity</p>
          <p className={"mt-2 text-3xl font-bold " + (inStock ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{format(product.available_quantity)} <span className="text-lg">{product.unit}</span></p>
          <p className={"mt-1 text-xs font-medium " + (inStock ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{inStock ? "In Stock" : "Out of Stock"}</p>
          <div className="mt-4 grid grid-cols-2 divide-x divide-border border-t border-border pt-3">
            <div><p className="text-xs text-muted-foreground">Reserved</p><p className="mt-1 text-lg font-bold">{format(product.reserved_quantity)}</p></div>
            <div><p className="text-xs text-muted-foreground">Total Stock</p><p className="mt-1 text-lg font-bold">{format(product.total_stock)}</p></div>
          </div>
        </section>
        <section className="barcode-scanner-racks min-w-0 space-y-3 rounded-xl border border-border p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rack location</h3>
          {product.racks?.map(rack => (
            <div key={JSON.stringify([rack.rack_id, rack.warehouse])} className="flex items-start gap-3">
              <Warehouse className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1"><p className="break-words font-bold">{rack.rack_code} {!rack.is_active && <span className="text-xs font-normal text-amber-600">(Inactive)</span>}</p><p className="break-words text-xs text-muted-foreground">{[rack.rack_name, rack.warehouse].filter(Boolean).join(" · ") || "Warehouse not recorded"}</p></div>
              <p className="barcode-rack-quantity text-right text-sm font-semibold">{format(rack.quantity)} {product.unit}</p>
            </div>
          ))}
          {!product.racks?.length && (product.configured_racks?.length ? product.configured_racks.map(rack => <div key={rack.rack_code} className="flex gap-3"><Warehouse className="h-5 w-5 shrink-0 text-muted-foreground"/><div className="min-w-0 flex-1"><p className="break-words font-semibold">{rack.rack_code}{!rack.is_active ? " (Inactive)" : ""}</p><p className="text-xs text-muted-foreground">{rack.rack_name || "Configured rack"} · No allocated stock recorded</p></div></div>) : <p className="text-sm text-muted-foreground">No rack assigned</p>)}
          {product.unallocated_quantity > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{format(product.unallocated_quantity)} {product.unit} not allocated to a rack</p>}
          {product.allocation_mismatch && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">Rack allocations exceed physical stock. Verify inventory balances.</p>}
        </section>
      </div>
    </article>
  );
};

function Scanner({ branchId, canScan }) {
  const [code, setCode] = React.useState("");
  const [result, setResult] = React.useState(null);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef(null);
  const pending = React.useRef(null);
  React.useEffect(() => () => pending.current?.abort(), []);

  const lookup = async raw => {
    if (!canScan) return;
    const value = String(raw ?? "").replace(/[\r\n]+$/, "");
    if (!value.trim() || value.length > 100) { setError("Enter a valid barcode or SKU."); return; }
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setResult(null); setError(""); setCode(value);
    try {
      const data = unwrap(await api.get("/inventory/barcode-scanner/", {
        params: { code: value, branch: branchId ?? "all" },
        headers: { "X-Branch-ID": String(branchId ?? "all") },
        signal: controller.signal,
        skipGlobalErrorToast: true,
      }));
      if (!controller.signal.aborted) setResult(data);
    } catch (err) {
      if (!controller.signal.aborted) {
        const status = err.response?.status;
        setError(status === 403 ? "You do not have permission to scan in this branch." : status === 400 ? "Invalid barcode or branch. Check the selected branch and try again." : "Unable to retrieve product information. Try again.");
      }
    } finally {
      if (!controller.signal.aborted) { setBusy(false); inputRef.current?.focus(); inputRef.current?.select(); }
    }
  };

  const reset = () => {
    pending.current?.abort(); setBusy(false); setCode(""); setResult(null); setError("");
    inputRef.current?.focus();
  };

  return (
    <div data-stock-module="barcode-scanner" className="w-full min-w-0 space-y-5 pb-10">
      <header className="rounded-2xl bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] p-5 text-white shadow-sm sm:p-6">
        <h1 className="flex items-center gap-3 text-2xl font-bold !text-white"><ScanBarcode className="h-7 w-7"/> Barcode Scanner</h1>
        <p className="mt-1 text-sm !text-slate-100">Scan a label to view product information and stock.</p>
      </header>
      <div className="w-full min-w-0 space-y-4">
        {!canScan ? <div role="alert" className="rounded-xl border border-border bg-card p-5 text-sm">You have view access only. Ask an administrator to grant Barcode Scanner → Scan permission.</div> : <>
          <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="barcode-scanner-toolbar">
              <form className="barcode-scanner-form space-y-2" onSubmit={event => { event.preventDefault(); lookup(code); }}>
                <label htmlFor="scan-code" className="block text-sm font-semibold">Barcode or SKU</label>
                <div className="flex min-w-0 gap-2"><Input ref={inputRef} id="scan-code" value={code} autoFocus autoComplete="off" spellCheck={false} maxLength={100} onChange={event => { pending.current?.abort(); setBusy(false); setCode(event.target.value); setError(""); setResult(null); }} placeholder="Scan or enter barcode" className="min-w-0 flex-1" /><Button type="submit" disabled={busy || !code.trim()}><Search className="mr-1 h-4 w-4"/> Search</Button></div>
              </form>
              <div className="barcode-scanner-actions"><CameraBarcodeScanner onScan={lookup} disabled={busy} preserveWhitespace/><Button type="button" variant="outline" size="sm" onClick={reset}><RotateCcw className="mr-2 h-4 w-4"/> Scan next</Button></div>
            </div>
            <p className="text-xs text-muted-foreground">Use the camera, a USB/Bluetooth keyboard scanner with Enter suffix, or enter a code manually.</p>
          </section>
          <div aria-live="polite" className="space-y-4">
            {busy && <p className="rounded-xl border border-border bg-card p-5 text-center text-sm text-muted-foreground">Looking up product…</p>}
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-500/5 p-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
            {result && !result.results.length && <div className="rounded-xl border border-border bg-card p-5 text-center"><p className="font-semibold">Product not found</p><p className="mt-1 break-all text-sm text-muted-foreground">No exact match for {result.code} in the selected branch scope.</p></div>}
            {result?.results.length > 1 && <p className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">{result.results.length} exact matches. Check the product and branch below.</p>}
            {result?.results.map(product => <Card key={product.resource_key} product={product}/>)}
          </div>
        </>}
      </div>
    </div>
  );
}
export default function BarcodeScannerPage() {
  const { user } = useAuth();
  const { branchId } = useActiveBranchFilter();
  return <Scanner key={String(branchId ?? "all") + ":" + String(user?.id ?? "")} branchId={branchId} canScan={hasPermission(user, "inventory.barcode_scanner.scan")} />;
}

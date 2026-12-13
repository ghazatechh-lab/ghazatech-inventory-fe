import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Barcode, Printer, Search, Trash2 } from "lucide-react";
import api, { unwrap } from "@/lib/api";
import { useActiveBranchFilter } from "@/hooks/useActiveBranchFilter";
import { useDebouncedValue } from "@/hooks/useDebounce";
import { SIZES, encodeBarcode, printBarcodeBatch } from "@/components/common/ProductBarcode";
import { toast } from "sonner";

const keyFor = (p, branch) => p.resource_key || `${p.source_branch_id || p.branch_id || p.branch?.id || p.branch || branch || 'unknown'}:${p.id}`;
const control = "h-10 rounded-lg border border-border bg-background px-3 text-sm";
const action = "inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50";

export default function BarcodePrintPage() {
  const { branchId, isAllBranches } = useActiveBranchFilter();
  return <BarcodeWorkspace key={String(branchId ?? 'all')} branchId={branchId} isAllBranches={isAllBranches} />;
}
function BarcodeWorkspace({ branchId, isAllBranches }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState("297x105");
  const [selected, setSelected] = useState({});
  const term = useDebouncedValue(search, 350);
  const query = useQuery({
    queryKey: ["barcode-print-products", branchId, term, page],
    queryFn: async () => unwrap(await api.get("/products/", {params:{branch:branchId || undefined, search:term || undefined, page, page_size:20}})),
  });
  const rows = Array.isArray(query.data) ? query.data : query.data?.results || [];
  const count = query.data?.count ?? rows.length;
  const printable = p => Boolean(encodeBarcode(p.sku) || encodeBarcode(p.barcode));
  const eligible = rows.filter(printable);
  const entries = Object.values(selected);
  const total = entries.reduce((n,p)=>n+Number(p.quantity || 0),0);
  const valid = entries.length > 0 && total <= 500 && entries.every(p=>Number.isInteger(Number(p.quantity)) && Number(p.quantity)>=1);
  const toggle = (p, checked) => setSelected(old=>{const next={...old}; const key=keyFor(p,branchId); if(checked) next[key]={...p,quantity:old[key]?.quantity || '1'}; else delete next[key]; return next;});
  const allChecked = eligible.length > 0 && eligible.every(p=>selected[keyFor(p,branchId)]);
  const togglePage = () => setSelected(old=>{const next={...old}; eligible.forEach(p=>{const k=keyFor(p,branchId); if(allChecked) delete next[k]; else next[k]=old[k] || {...p,quantity:'1'};}); return next;});
  return <div className="space-y-6 pb-10">
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#082a4a] via-[#0d4678] to-[#2e7197] p-6 text-white shadow-lg">
      <div><p className="text-xs font-bold uppercase tracking-widest text-amber-300">Inventory labels</p><h1 className="mt-2 flex items-center gap-3 text-3xl font-bold !text-white"><Barcode/> Barcode Printing</h1><p className="mt-2 !text-slate-100">Select multiple products and print their labels in one batch.</p></div>
      <button className={`${action} border-amber-400 bg-amber-400 text-slate-950`} disabled={!valid} onClick={()=>{if(!printBarcodeBatch(entries,size)) toast.error('Unable to print. Check quantities, barcode values and browser pop-up permissions.');}}><Printer size={18}/> Print {total || 0} labels</button>
    </section>
    <div className="grid gap-4 sm:grid-cols-3">{[["Selected products",entries.length],["Total labels",total],["Branch",isAllBranches?'Consolidated':branchId || 'Current']].map(([label,value])=><div key={label} className="rounded-2xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}</div>
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold">Product catalogue</h2><p className="text-sm text-muted-foreground">Selections stay in the print queue across searches and pages.</p></div><label className="flex flex-col gap-1 text-sm">Label size<select className={control} value={size} onChange={e=>setSize(e.target.value)}>{SIZES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label></div>
      <div className="flex flex-wrap items-center gap-3"><div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-3 text-muted-foreground" size={16}/><input aria-label="Search products" className={`${control} w-full pl-9`} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Search name, SKU or barcode"/></div><button className={action} disabled={!eligible.length} onClick={togglePage}>{allChecked?'Deselect page':'Select all on page'}</button></div>
      {query.isError && <div role="alert" className="text-red-600">Unable to load products. <button onClick={()=>query.refetch()} className="underline">Retry</button></div>}
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/50 text-muted-foreground"><tr>{['Select','Product','SKU','Branch','Barcode'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(p=>{const k=keyFor(p,branchId);return <tr key={k} className="border-b border-border"><td className="p-3"><input type="checkbox" aria-label={`Select ${p.product_name}`} disabled={!printable(p)} checked={Boolean(selected[k])} onChange={e=>toggle(p,e.target.checked)}/></td><td className="p-3 font-medium">{p.product_name}</td><td className="p-3">{p.sku}</td><td className="p-3">{p.branch_code || p.branch_name || p.source_branch_name || '—'}</td><td className="p-3">{(encodeBarcode(p.sku)||encodeBarcode(p.barcode))?.text || 'Not printable'}</td></tr>})}</tbody></table></div>
      {!rows.length && <p className="py-5 text-center text-muted-foreground">{query.isFetching?'Loading products…':'No products found'}</p>}
      <div className="flex items-center justify-between gap-2 text-sm"><span>{count} matching products</span><div className="flex items-center gap-2"><button className={action} disabled={page===1 || query.isFetching} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{page}</span><button className={action} disabled={query.isFetching || (!query.data?.next && page*20>=count)} onClick={()=>setPage(p=>p+1)}>Next</button></div></div>
    </section>
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5"><div className="flex items-center justify-between"><h2 className="font-bold">Print queue</h2><button className={action} disabled={!entries.length} onClick={()=>setSelected({})}>Clear queue</button></div>{!entries.length && <p className="text-sm text-muted-foreground">Select products above to build a print batch.</p>}{Object.entries(selected).map(([k,p])=><div key={k} className="flex flex-wrap items-center gap-3 border-b border-border py-3"><div className="min-w-[180px] flex-1"><p className="font-medium">{p.product_name}</p><p className="text-xs text-muted-foreground">{p.sku} · {p.branch_code || p.branch_name || p.source_branch_name || ''}</p></div><label className="flex items-center gap-2 text-sm">Copies<input type="number" min="1" max="500" step="1" className={`${control} w-24`} value={p.quantity} onChange={e=>setSelected(old=>({...old,[k]:{...old[k],quantity:e.target.value}}))}/></label><button aria-label={`Remove ${p.product_name}`} className={action} onClick={()=>toggle(p,false)}><Trash2 size={16}/></button></div>)}{entries.length>0 && !valid && <p role="alert" className="text-sm text-red-600">Enter positive whole-number copies, up to 500 labels per batch.</p>}<p className="text-xs text-muted-foreground">One label per paper page. Choose matching printer paper size, 100% scale, no margins and no browser headers or footers.</p></section>
  </div>;
}

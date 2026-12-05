import React from "react";

export default function RackBalanceSummary({ stocks = [], allocations = [], showVariant = false, variants = [] }) {
  const stockById = new Map(stocks.map((stock) => [String(stock.id), stock]));
  const visible = allocations.filter((row) => stockById.has(String(row.stock_id)) && Number(row.quantity) > 0);
  const totals = visible.reduce((acc, row) => {
    const key = String(row.stock_id);
    acc[key] = (acc[key] || 0) + Number(row.quantity);
    return acc;
  }, {});
  const invalid = stocks.some((stock) => (totals[String(stock.id)] || 0) > Number(stock.current_stock || 0));
  const variantName = (id) => {
    const variant = variants.find((row) => String(row.id) === String(id));
    return id == null || variant?.is_base ? "Base product" : Object.values(variant?.attributes || {}).join(" / ") || `Variant #${id}`;
  };
  return (
    <div className="space-y-3">
      {invalid && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">Rack allocation exceeds physical stock in a warehouse. Reconcile the allocation before transferring.</p>}
      {visible.length ? (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
          <table className="w-full min-w-[400px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-muted-foreground dark:bg-white/5"><tr>
              <th className="px-3 py-2 font-semibold">Rack</th>
              <th className="px-3 py-2 font-semibold">Warehouse</th>
              {showVariant && <th className="px-3 py-2 font-semibold">Variant</th>}
              <th className="px-3 py-2 text-right font-semibold">Allocated Qty</th>
              <th className="px-3 py-2 text-right font-semibold">Available Qty</th>
            </tr></thead>
            <tbody>{visible.map((row) => {
              const stock = stockById.get(String(row.stock_id));
              const available = (totals[String(stock.id)] || 0) > Number(stock.current_stock || 0) ? 0 : Math.max(0, Number(row.quantity) - Number(stock.reserved_stock || 0) - Number(stock.damaged_stock || 0));
              return <tr key={`${row.stock_id}-${row.rack_id}`} className="border-t border-slate-200 dark:border-white/10">
                <td className="px-3 py-2 font-medium">{row.rack_code || `Rack #${row.rack_id}`}{row.rack_name ? ` — ${row.rack_name}` : ""}</td>
                <td className="px-3 py-2">{stock.warehouse || "Default warehouse"}</td>
                {showVariant && <td className="px-3 py-2">{variantName(row.variant_id)}</td>}
                <td className="px-3 py-2 text-right tabular-nums">{row.quantity}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{available}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      ) : <p className="text-sm text-muted-foreground">No rack stock allocated for this selection.</p>}
      <p className="text-xs text-muted-foreground">Available Qty is a conservative transfer limit: warehouse-level reserved and damaged quantities are withheld from each rack. These limits are not additive. Use Transfers → Rack Transfer to move or assign existing stock.</p>
    </div>
  );
}

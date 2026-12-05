import React from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import api, { unwrap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { HISTORY_PERMISSION, HistoryAction, RecordHistoryButton, historyDate } from "@/components/common/RecordHistory";
import { useDebouncedValue } from "@/hooks/useDebounce";

const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground";
const initial = { search: "", model: "", record_id: "", action: "", branch: "", source_db: "" };
const fromParams = params => Object.fromEntries(Object.keys(initial).map(key => [key, params.get(key) || ""]));

export default function RecordHistoryPage() {
  const { user } = useAuth();
  const allowed = hasPermission(user, HISTORY_PERMISSION);
  const [urlParams, setUrlParams] = useSearchParams();
  const [filters, setFilters] = React.useState(() => fromParams(urlParams));
  const [page, setPage] = React.useState(1);
  const urlKey = urlParams.toString();
  React.useEffect(() => { setFilters(fromParams(new URLSearchParams(urlKey))); setPage(1); }, [urlKey]);
  const search = useDebouncedValue(filters.search, 350);
  const model = useDebouncedValue(filters.model, 350);
  const recordId = useDebouncedValue(filters.record_id, 350);
  const params = { search: search || undefined, model: model || undefined, record_id: model && recordId ? recordId : undefined,
    action: filters.action || undefined, source_db: filters.source_db || undefined, history_branch: filters.branch || undefined, page, page_size: 20 };
  const branches = useQuery({ queryKey: ["history-branches", user?.id], enabled: allowed,
    queryFn: async () => unwrap(await api.get("/branches/selector-options/", { skipGlobalErrorToast: true })), retry: false });
  const query = useQuery({ queryKey: ["record-history-list", user?.id, params], enabled: allowed,
    queryFn: async () => unwrap(await api.get("/audit-logs/record-history/", { params, skipGlobalErrorToast: true })),
    staleTime: 0, retry: false });
  const change = (field, value) => { setFilters(old => ({ ...old, [field]: value, ...(field === "model" || field === "record_id" || field === "branch" ? { source_db: "" } : {}) })); setPage(1); };
  if (!allowed) return <p role="alert">You do not have permission to view record history.</p>;
  const rows = query.data?.results || [];
  const options = Array.isArray(branches.data) ? branches.data : [];
  const modelOptions = query.data?.models || [];
  return <div className="w-full space-y-5 pb-10">
    <PageHeader eyebrow="Settings & Security" title="Record History" icon={History}
      subtitle="Review who added, updated, deleted or restored business records, with timestamps and physical branch identities." />
    <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Activity history</h2><p className="mt-1 text-xs text-muted-foreground">Only recorded events from branches you are allowed to access are displayed.</p></div><Button variant="outline" size="sm" type="button" onClick={() => { setFilters(initial); setUrlParams({}); setPage(1); }}>Clear filters</Button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="space-y-1 text-xs font-semibold">Search<input className={inputClass} value={filters.search} onChange={e => change("search", e.target.value)} placeholder="Actor, model or record ID" /></label>
        <label className="space-y-1 text-xs font-semibold">Model<select className={inputClass} value={filters.model} onChange={e => change("model", e.target.value)}><option value="">All models</option>{modelOptions.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="space-y-1 text-xs font-semibold">Record ID<input className={inputClass} value={filters.record_id} disabled={!filters.model} onChange={e => change("record_id", e.target.value)} placeholder="Select model first" /></label>
        <label className="space-y-1 text-xs font-semibold">Action<select className={inputClass} value={filters.action} onChange={e => change("action", e.target.value)}><option value="">All actions</option><option value="CREATED">Added</option><option value="UPDATED">Updated</option><option value="DELETED">Deleted</option><option value="RESTORED">Restored</option></select></label>
        <label className="space-y-1 text-xs font-semibold">Branch<select className={inputClass} value={filters.branch} onChange={e => change("branch", e.target.value)}><option value="">Accessible branches</option>{hasPermission(user, "branches.view_all") && <option value="global">Shared / unassigned</option>}{options.map(branch => <option key={branch.id} value={branch.id}>{branch.branch_code} — {branch.branch_name}</option>)}</select></label>
      </div>
      {query.isPending ? <p className="py-10 text-center text-sm text-muted-foreground">Loading record history…</p> : query.isError ? <div role="alert" className="rounded-lg border p-5 text-sm">Unable to load record history. <Button type="button" variant="outline" size="sm" onClick={() => query.refetch()}>Retry</Button></div> : <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[840px] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{["Date & time", "Action", "Performed by", "Model / record", "Branch", "Details"].map(label => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y">{rows.map(row => <tr key={row.id}><td className="whitespace-nowrap px-4 py-3">{historyDate(row.occurred_at)}</td><td className="px-4 py-3"><HistoryAction action={row.action} /></td><td className="px-4 py-3 font-medium">{row.actor_name}</td><td className="px-4 py-3"><p>{row.model}</p><p className="text-xs text-muted-foreground">#{row.record_id} · {row.source_db}</p></td><td className="px-4 py-3">{row.branch_name || (row.branch_id ? `Branch #${row.branch_id}` : "Shared / unassigned")}</td><td className="px-4 py-3"><RecordHistoryButton identity={{ model: row.model, record_id: row.record_id, branch: row.branch_id, source_db: row.source_db }} /></td></tr>)}{!rows.length && <tr><td colSpan={6} className="p-10 text-center text-muted-foreground">No matching history events.</td></tr>}</tbody></table></div>}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>{query.data?.count || 0} events · Page {page}</span><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1 || query.isFetching} onClick={() => setPage(p => p - 1)}>Previous</Button><Button type="button" variant="outline" size="sm" disabled={!query.data?.next || query.isFetching} onClick={() => setPage(p => p + 1)}>Next</Button></div></div>
    </section>
  </div>;
}

import React from "react";
import { History } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import api, { unwrap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const HISTORY_PERMISSION = "settings.record_history.view";
export const historyIdentity = (record) => record?._record_history || null;
export const historyDate = (value) => value && !Number.isNaN(Date.parse(value))
  ? new Date(value).toLocaleString() : "Not recorded";
export const historyParams = (identity) => ({
  model: identity.model, record_id: identity.record_id,
  history_branch: identity.branch ?? "global", source_db: identity.source_db || undefined,
});
const eventText = { CREATED: "Added", UPDATED: "Updated", DELETED: "Deleted", RESTORED: "Restored" };

export function useRecordHistory(identity, enabled, page = 1) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["record-history", user?.id, identity?.model, identity?.record_id, identity?.branch, identity?.source_db, page],
    enabled: Boolean(identity?.model && identity?.record_id && enabled && hasPermission(user, HISTORY_PERMISSION)),
    queryFn: async () => unwrap(await api.get("/audit-logs/record-history/", {
      params: { ...historyParams(identity), summary: 1, page, page_size: 20 }, skipGlobalErrorToast: true,
    })),
    staleTime: 0, refetchOnMount: "always", retry: false,
  });
}

export function HistoryAction({ action }) {
  const color = action === "DELETED" ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
    : action === "CREATED" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>{eventText[action] || action}</span>;
}

export function HistoryEvents({ rows }) {
  if (!rows.length) return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No history recorded for this record. Earlier changes may predate history tracking.</p>;
  return <div className="divide-y rounded-xl border bg-background">
    {rows.map(event => <div key={event.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0 flex-1">
        <HistoryAction action={event.action} />
        <p className="mt-2 break-words text-sm font-semibold text-foreground">{event.actor_name || "System / unidentified"}</p>
        <p className="mt-1 break-words text-xs text-muted-foreground">{event.model} · Record #{event.record_id}</p>
        {Boolean(event.changed_fields?.length) && <p className="mt-1 break-words text-xs text-muted-foreground">Fields: {event.changed_fields.join(", ")}</p>}
      </div>
      <div className="text-right text-xs text-muted-foreground">
        <p>{historyDate(event.occurred_at)}</p>
        <p className="mt-1">{event.branch_name || (event.branch_id ? `Branch #${event.branch_id}` : "Shared / unassigned")}</p>
      </div>
    </div>)}
  </div>;
}

export function RecordHistoryButton({ record, identity: explicitIdentity, label = "View history" }) {
  const { user } = useAuth();
  const identity = explicitIdentity || historyIdentity(record);
  const [open, setOpen] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const allowed = hasPermission(user, HISTORY_PERMISSION);
  const query = useRecordHistory(identity, open && allowed, page);
  if (!allowed || !identity) return null;
  const changeOpen = value => { if (value) setPage(1); setOpen(value); };
  return <span className="inline-flex" onClick={event => event.stopPropagation()}>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button type="button" variant="outline" size="sm" className="gap-2 whitespace-nowrap bg-background text-foreground"><History className="h-4 w-4" />{label}</Button></DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto text-foreground" onClick={event => event.stopPropagation()}>
        <DialogHeader><DialogTitle>Record history</DialogTitle><DialogDescription>{identity.model} · Record #{identity.record_id}</DialogDescription></DialogHeader>
        {query.isPending ? <p className="py-6 text-sm text-muted-foreground">Loading history…</p> : query.isError ? <div role="alert" className="rounded-xl border p-4 text-sm">Unable to load history for this identity. Check access or use the Record History page to select the exact source.<Button type="button" variant="outline" size="sm" className="mt-3 block" onClick={() => query.refetch()}>Retry</Button></div> : <>
          <HistoryEvents rows={query.data?.results || []} />
          <div className="flex items-center justify-between gap-2 text-sm">
            <Button type="button" variant="outline" size="sm" disabled={page <= 1 || query.isFetching} onClick={() => setPage(p => p - 1)}>Previous</Button>
            <span>Page {page} · {query.data?.count || 0} events</span>
            <Button type="button" variant="outline" size="sm" disabled={!query.data?.next || query.isFetching} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  </span>;
}

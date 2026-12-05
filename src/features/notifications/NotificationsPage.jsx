import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api, { unwrap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useOpenNotification } from "@/hooks/useOpenNotification";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/common/States";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatDateTime } from "@/lib/utils";
import { ArrowRight, CheckCheck } from "lucide-react";
import { toast } from "sonner";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const openNotification = useOpenNotification();
  const [page, setPage] = React.useState(1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifs-page", user?.id, page], enabled: Boolean(user?.id),
    queryFn: async () => unwrap(await api.get("/notifications/", { params: { page, page_size: 30 } })),
    refetchInterval: user?.is_superuser ? 5000 : false, refetchOnWindowFocus: true,
  });
  const markAll = async () => {
    try {
      await api.post("/notifications/mark-all-read/");
      for (const key of ["notifs-page", "notif-count", "notifications-drawer", "notifications"]) qc.invalidateQueries({ queryKey: [key] });
      toast.success("Marked all as read");
    } catch (error) { if (!error?.__apiErrorShown) toast.error("Unable to mark notifications as read."); }
  };
  if (isLoading) return <LoadingState />;
  const items = data?.results || [];
  return <div className="space-y-4">
    <PageHeader title="Notifications" subtitle="System events, employee activity, alerts and reminders" actions={<Button variant="outline" onClick={markAll}><CheckCheck className="w-4 h-4 mr-1.5" /> Mark all as read</Button>} />
    {isError ? <div role="alert" className="card-surface p-6">Unable to load notifications. <Button variant="outline" onClick={() => refetch()}>Retry</Button></div> : items.length === 0 ? <div className="card-surface p-6"><EmptyState /></div> : <div className="space-y-2">
      {items.map(n => <button type="button" onClick={() => openNotification(n)} key={n.id} className={`card-surface w-full p-4 flex items-center justify-between text-left hover:border-blue-400/50 ${n.is_read ? "opacity-70" : "border-blue-500/30"}`}>
        <div className="min-w-0 pr-4"><div className="flex flex-wrap items-center gap-2 mb-1"><StatusBadge status={n.priority} /><div className="text-sm font-medium text-foreground">{n.title}</div>{!n.is_read && <span className="h-2 w-2 rounded-full bg-blue-500" aria-label="Unread" />}</div><div className="text-xs text-muted-foreground break-words">{n.message}</div><div className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</div></div>
        {n.notification_type === "RECORD_ACTIVITY" && <ArrowRight className="h-4 w-4 shrink-0 text-blue-500" aria-label="Open record" />}
      </button>)}
    </div>}
    <div className="flex items-center justify-between text-sm"><span>Page {page} · {data?.count || 0} notifications</span><div className="flex gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button><Button variant="outline" disabled={!data?.next} onClick={() => setPage(p => p + 1)}>Next</Button></div></div>
  </div>;
}

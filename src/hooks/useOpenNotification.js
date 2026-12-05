import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import api, { unwrap } from "@/lib/api";
import { getStoredBranchId } from "@/lib/branchDatabase";

export function useOpenNotification() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user, setBranchOverride } = useAuth();
  return async (notification, onClose) => {
    try {
      const data = unwrap(await api.post(`/notifications/${notification.id}/open/`));
      for (const key of ["notif-count", "notifications-drawer", "notifs-page", "notifications"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      const target = data?.target;
      if (!target) {
        if (notification.notification_type === "RECORD_ACTIVITY") toast.info("Record link is no longer available.");
        return;
      }
      // Server supplies an allowlisted relative route, never an external URL.
      if (typeof target.path !== "string" || !/^\/(?![\/\\])/.test(target.path) || target.path.includes("\\")) return;
      onClose?.();
      if (target.branch_id && String(target.branch_id) !== getStoredBranchId()) {
        if (!user?.is_superuser) return;
        setBranchOverride(Number(target.branch_id));
        // A full navigation discards static React Query caches from the previous
        // physical tenant before any detail page requests its overlapping ID.
        window.location.assign(target.path);
        return;
      }
      // Re-open a current detail after another employee changed it.
      await queryClient.invalidateQueries();
      navigate(target.path);
    } catch (error) {
      if (!error?.__apiErrorShown) toast.error("Unable to open notification.");
    }
  };
}

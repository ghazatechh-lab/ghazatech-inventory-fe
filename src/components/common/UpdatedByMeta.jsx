import React from "react";
import "./record-history-header.css";
import { useAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { HISTORY_PERMISSION, historyIdentity, historyDate, useRecordHistory, RecordHistoryButton } from "@/components/common/RecordHistory";

/** Attribution appears in record details, never as automatic list columns. */
export function UpdatedByMeta({ record, compact = false }) {
  const { user } = useAuth();
  const allowed = hasPermission(user, HISTORY_PERMISSION);
  const identity = historyIdentity(record);
  const query = useRecordHistory(identity, allowed);
  if (!allowed || !record || typeof record !== "object") return null;
  const resolve = (...keys) => {
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim() && !/^\d+$/.test(value.trim())) return value;
      if (value && typeof value === "object") {
        const name = value.full_name || value.name || value.username || value.email;
        if (name) return name;
      }
    }
    return "Not recorded";
  };
  const summary = query.data?.summary || {};
  const people = [
    ["Added By", summary.added, resolve("added_by_name", "created_by_name", "created_by_username", "created_by", "added_by"), record.added_by_at || record.created_at],
    ["Updated By", summary.updated, resolve("updated_by_name", "last_updated_by_name", "updated_by"), record.updated_by_at],
  ];
  return <div className={compact
    ? "record-history-compact mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-foreground"
    : "flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border bg-background px-4 py-3 text-sm text-foreground"}>
    {people.map(([label, event, fallback, stamp]) => {
      const actor = event?.actor_name || fallback;
      return <span key={label}><strong>{label}:</strong> {actor}
        {actor !== "Not recorded" && (event?.occurred_at || stamp) && <span className="ml-1 opacity-75">({historyDate(event?.occurred_at || stamp)})</span>}
      </span>;
    })}
    {summary.deleted && <span><strong>Last deletion:</strong> {summary.deleted.actor_name} ({historyDate(summary.deleted.occurred_at)})</span>}
    <RecordHistoryButton record={record} />
    {identity && query.isError && <span className="text-xs opacity-80">History unavailable.</span>}
  </div>;
}

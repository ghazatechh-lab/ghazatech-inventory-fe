import React from "react";

/** Loads one additional backend page when the end of the list approaches. */
export function InfiniteScrollTrigger({ hasMore, isFetchingMore, fetchMore, loaded, total }) {
  const target = React.useRef(null);
  const locked = React.useRef(false);
  React.useEffect(() => { if (!isFetchingMore) locked.current = false; }, [isFetchingMore]);
  React.useEffect(() => {
    if (!hasMore || isFetchingMore || typeof IntersectionObserver === "undefined") return;
    const node = target.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !locked.current) {
        locked.current = true;
        fetchMore();
      }
    }, { rootMargin: "280px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isFetchingMore, fetchMore, loaded]);
  return <div ref={target} role="status" aria-live="polite" className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
    <span>Showing {loaded} of {total}</span>
    <span>{isFetchingMore ? "Loading more records…" : hasMore ? "Scroll down to load more" : "All records loaded"}</span>
  </div>;
}

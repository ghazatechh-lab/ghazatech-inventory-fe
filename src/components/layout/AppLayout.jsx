import "@/styles/inventory-alignment-fix.css";
import React from "react";
import { useIsFetching } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Outlet } from "react-router-dom";

import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MobileSidebar } from "@/components/layout/MobileSidebar";

const SIDEBAR_STORAGE_KEY = "ghazatech-sidebar-collapsed";

const getInitialSidebarState = () => {
  if (typeof window === "undefined") return false;

  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

function PageNetworkLoadingIndicator() {
  const fetching = useIsFetching();
  // A subtle progress line works for native tables and custom list layouts.
  // Do not hide populated rows during refreshes.
  return fetching > 0 ? (
    <div role="status" aria-label="Loading updated records" className="pointer-events-none absolute bottom-0 left-0 right-0 z-30 h-1 overflow-hidden bg-sky-100 dark:bg-sky-950">
      <div className="h-full w-1/3 animate-pulse rounded-full bg-sky-500" />
    </div>
  ) : null;
}

export function AppLayout() {
  const [collapsed, setCollapsed] = React.useState(getInitialSidebarState);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const toggleSidebar = React.useCallback(() => {
    setCollapsed((current) => {
      const next = !current;

      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // The layout still works when browser storage is unavailable.
      }

      return next;
    });
  }, []);

  return (
    <div
      data-sidebar-collapsed={collapsed ? "true" : "false"}
      className="grain flex h-dvh min-h-0 w-full overflow-hidden bg-slate-50 text-slate-900 transition-colors dark:bg-[#0A0E17] dark:text-slate-100"
    >
      {/*
        The desktop sidebar owns the full viewport height and never joins the
        page scroll. Its navigation area scrolls internally when required.
      */}
      <div className="sidebar-desktop-shell sticky top-0 hidden h-dvh min-h-0 shrink-0 self-start overflow-hidden lg:block">
        <Sidebar collapsed={collapsed} onToggle={toggleSidebar} />
      </div>

      <MobileSidebar open={mobileOpen} onOpenChange={setMobileOpen} />

      {/* Prevent the content column from increasing the document height. */}
      <div className="app-content-shell flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden transition-[width,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]">
        <div className="relative z-20 shrink-0">
          <Header onOpenMobileSidebar={() => setMobileOpen(true)} />
          <PageNetworkLoadingIndicator />
        </div>

        {/* Only this section scrolls. The sidebar and header remain visible. */}
        <main className="fade-in-up min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-4 transition-colors sm:p-6 lg:p-8 dark:bg-transparent">
          <div className="app-page-frame">
            <Outlet />
            <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-2 py-5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              <span>© {new Date().getFullYear()} GhazaTech. All rights reserved.</span>
              <a href="https://www.ghazatech.com/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline dark:text-sky-300">Visit GhazaTech website <ExternalLink className="h-3.5 w-3.5" /></a>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}

export default AppLayout;

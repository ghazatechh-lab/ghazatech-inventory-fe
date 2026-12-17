import {
  Barcode,
  ScanBarcode,
  BadgeDollarSign,
  Banknote,
  BarChart3,
  BookOpenText,
  Boxes,
  Building2,
  Calculator,
  CalendarCheck,
  CalendarDays,
  CarFront,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe2,
  HandCoins,
  History,
  Landmark,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  PackageCheck,
  Package,
  PackageSearch,
  Warehouse,
  ArrowRightLeft,
  SlidersHorizontal,
  PackagePlus,
  ReceiptText,
  RotateCcw,
  Rows3,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Tag,
  TrendingDown,
  Truck,
  UserCog,
  UserSquare2,
  Users,
  Wallet,
  WalletCards,
  Wrench,
  FileBadge2,
} from "lucide-react";

import { canAccessModule, hasPermission, isAdmin } from "@/lib/permissions";

export const modules = [
  {
    id: "dashboard",
    key: "dashboard",
    order: 1,
    title: "Dashboard",
    shortTitle: "Dashboard",
    description:
      "View business performance, alerts, activities, and operational summaries.",
    icon: LayoutDashboard,
    path: "/dashboard",
    landingPath: "/dashboard",
    color: "blue",
    items: [
      {
        id: "dashboard-overview",
        label: "Dashboard",
        to: "/dashboard",
        icon: LayoutDashboard,
      },
    ],
  },

  {
    id: "inventory",
    key: "inventory",
    order: 2,
    title: "Inventory",
    shortTitle: "Inventory",
    description:
      "Manage products, categories, brands, racks, stock, movements, adjustments, and transfers.",
    icon: Boxes,
    path: "/inventory",
    landingPath: "/inventory/products",
    color: "emerald",
    permissionModule: "inventory",
    items: [
      {
        id: "inventory-categories",
        label: "Categories",
        to: "/inventory/categories",
        icon: Layers,
        permission: "inventory.categories.view",
      },
      {
        id: "inventory-brands",
        label: "Brands",
        to: "/inventory/brands",
        icon: Tag,
        permission: "inventory.brands.view",
      },
      {
        id: "inventory-racks",
        label: "Racks",
        to: "/inventory/racks",
        icon: Rows3,
        permission: "inventory.racks.view",
      },
      {
        id: "inventory-products",
        label: "Products",
        to: "/inventory/products",
        icon: Package,
        permission: "inventory.products.view",
      },
      {
        id: "inventory-barcodes",
        label: "Barcode Printing",
        to: "/inventory/barcodes",
        icon: Barcode,
        permission: "inventory.products.view",
      },
      {
        id: "inventory-barcode-scanner",
        label: "Barcode Scanner",
        to: "/inventory/barcode-scanner",
        icon: ScanBarcode,
        permission: "inventory.barcode_scanner.view",
      },
      {
        id: "inventory-stock",
        label: "Stock Overview",
        to: "/inventory/stock",
        icon: Warehouse,
        permission: "inventory.stock.view",
      },
      {
        id: "inventory-movements",
        label: "Stock Movements",
        to: "/inventory/movements",
        icon: ArrowRightLeft,
        permission: "inventory.movements.view",
      },
      {
        id: "inventory-adjustments",
        label: "Stock Adjustments",
        to: "/inventory/adjustments",
        icon: SlidersHorizontal,
        permission: "inventory.adjustments.view",
      },
      {
        id: "inventory-low-stock",
        label: "Low Stock Items",
        to: "/inventory/low-stock",
        icon: PackageSearch,
        permission: "inventory.low_stock.view",
        badge: "!",
      },
      {
        id: "inventory-transfers",
        label: "Stock Transfer",
        group: "Transfers",
        to: "/transfers",
        icon: ArrowRightLeft,
        permission: "inventory.transfers.view",
      },
      {
        id: "inventory-rack-transfers",
        label: "Rack Transfer",
        group: "Transfers",
        to: "/transfers/rack-transfer",
        icon: Rows3,
        permission: "inventory.rack_transfers.view",
      },
    ],
  },

  {
    id: "purchase",
    key: "purchase",
    order: 3,
    title: "Purchase",
    shortTitle: "Purchase",
    description:
      "Manage suppliers, purchase orders, goods receipt, bills, payments, returns, credits, and expenses.",
    icon: ShoppingCart,
    path: "/purchases",
    landingPath: "/purchases/orders",
    color: "rose",
    permissionModule: "purchase",
    items: [
      {
        id: "purchase-suppliers",
        label: "Suppliers",
        to: "/suppliers",
        icon: Users,
        permission: "purchase.suppliers.view",
      },
      {
        id: "purchase-orders",
        label: "Purchase Orders",
        to: "/purchases/orders",
        icon: FileText,
        permission: "purchase.purchase_orders.view",
      },
      {
        id: "purchase-shipments",
        label: "Shipments",
        to: "/shipments",
        icon: Truck,
        permission: "purchase.shipments.view",
      },
      {
        id: "purchase-grn",
        label: "Goods Received Notes",
        to: "/purchases/grn",
        icon: PackageCheck,
        permission: "purchase.grn.view",
      },
      {
        id: "purchase-supplier-bills",
        label: "Supplier Bills",
        to: "/purchases/supplier-bills",
        icon: ReceiptText,
        permission: "purchase.supplier_bills.view",
      },
      {
        id: "purchase-supplier-payments",
        label: "Supplier Payments",
        to: "/purchases/supplier-payments",
        icon: HandCoins,
        permission: "purchase.supplier_payments.view",
      },
      {
        id: "purchase-supplier-returns",
        label: "Supplier Returns",
        to: "/purchases/supplier-returns",
        icon: RotateCcw,
        permission: "purchase.supplier_returns.view",
      },
      {
        id: "purchase-vendor-credits",
        label: "Supplier Credit",
        to: "/purchases/vendor-credits",
        icon: BadgeDollarSign,
        permission: "purchase.vendor_credits.view",
      },
      {
        id: "purchase-expenses",
        label: "Purchase Expenses",
        to: "/purchases/purchase-expenses",
        icon: WalletCards,
        permission: "purchase.expenses.view",
      },
    ],
  },

  {
    id: "sales",
    key: "sales",
    order: 4,
    title: "Sales",
    shortTitle: "Sales",
    description:
      "Manage customers, quotations, orders, invoices, direct sales, payments, returns, and pricing.",
    icon: BarChart3,
    path: "/sales",
    landingPath: "/sales/quotations",
    color: "amber",
    permissionModule: "sales",
    items: [
      {
        id: "sales-customers",
        label: "Customers",
        to: "/customers",
        icon: Users,
        permission: "sales.customers.view",
      },
      {
        id: "sales-quotations",
        label: "Quotations",
        to: "/sales/quotations",
        icon: FileText,
        permission: "sales.quotations.view",
      },
      {
        id: "sales-orders",
        label: "Sales Orders",
        to: "/sales/orders",
        icon: PackageCheck,
        permission: "sales.orders.view",
      },
      {
        id: "sales-invoices",
        label: "Invoices",
        to: "/sales/invoices",
        icon: ReceiptText,
        permission: "sales.invoices.view",
      },
      {
        id: "sales-pos",
        label: "Direct Sale / POS",
        to: "/sales/pos",
        icon: ShoppingCart,
        permission: "sales.pos.view",
      },
      {
        id: "sales-delivery-notes",
        label: "Delivery Notes",
        to: "/sales/delivery-notes",
        icon: Truck,
        permission: "sales.orders.view",
      },
      {
        id: "sales-payments",
        label: "Sales Payments",
        to: "/sales/payments",
        icon: Wallet,
        permission: "sales.sales_payments.view",
      },
      {
        id: "sales-returns",
        label: "Sales Returns",
        to: "/sales/returns",
        icon: RotateCcw,
        permission: "sales.returns.view",
      },
      {
        id: "sales-price-lists",
        label: "Price Lists & Discounts",
        to: "/sales/price-lists",
        icon: Tag,
        permission: "sales.price_lists.view",
      },
    ],
  },

  {
    id: "service-repairs",
    key: "service-repairs",
    order: 4.5,
    title: "Service & Repair",
    shortTitle: "Service & Repair",
    description: "Manage customer service jobs, technician assignments, repairs, and job history.",
    icon: Wrench,
    path: "/service-repairs",
    landingPath: "/service-repairs",
    color: "violet",
    // Preserve existing backend authorization until dedicated service permissions are introduced.
    permissionModule: "sales",
    items: [
      {
        id: "service-jobs",
        label: "Service Jobs",
        to: "/service-repairs",
        icon: Wrench,
        permission: "sales.invoices.view",
      },
      {
        id: "service-history",
        label: "Service History",
        to: "/service-repairs/history",
        icon: History,
        permission: "sales.invoices.view",
      },
    ],
  },

  {
    id: "accounting",
    key: "accounting",
    order: 5,
    title: "Accounting",
    shortTitle: "Accounting",
    description:
      "Manage ledgers, journals, receivables, payables, banking, assets, tax, budgets, and period closing.",
    icon: Landmark,
    path: "/finance",
    landingPath: "/finance/dashboard",
    color: "cyan",
    permissionModule: "accounting",
    items: [
      {
        id: "accounting-dashboard",
        number: "00",
        section: "Overview",
        label: "Dashboard",
        to: "/finance/dashboard",
        icon: LayoutDashboard,
        permission: "accounting.dashboard.view",
      },
      {
        id: "accounting-chart-of-accounts",
        number: "01",
        section: "Core Ledgers",
        label: "Chart of Accounts",
        to: "/finance/chart-of-accounts",
        icon: BookOpenText,
        permission: "accounting.chart_of_accounts.view",
      },
      {
        id: "accounting-journal-entries",
        number: "02",
        section: "Core Ledgers",
        label: "Journal Entries",
        to: "/finance/journal-entries",
        icon: FileText,
        permission: "accounting.journal_entries.view",
      },
      {
        id: "accounting-general-ledger",
        number: "03",
        section: "Core Ledgers",
        label: "General Ledger",
        to: "/finance/general-ledger",
        icon: BookOpenText,
        permission: "accounting.general_ledger.view",
      },
      {
        id: "accounting-receivables",
        number: "04",
        section: "Receivables & Payables",
        label: "Accounts Receivable",
        to: "/finance/receivables",
        icon: HandCoins,
        permission: "accounting.receivables.view",
      },
      {
        id: "accounting-payables",
        number: "05",
        section: "Receivables & Payables",
        label: "Accounts Payable",
        to: "/finance/payables",
        icon: Wallet,
        permission: "accounting.payables.view",
      },
      {
        id: "accounting-bank-cash",
        number: "06",
        section: "Cash & Bank",
        label: "Bank & Cash",
        to: "/finance/bank-accounts",
        icon: Landmark,
        permission: "accounting.bank_cash.view",
      },
      {
        id: "accounting-cash-registers",
        number: "06A",
        section: "Cash & Bank",
        label: "Cash Registers",
        to: "/finance/cash-registers",
        icon: WalletCards,
        permission: "accounting.bank_cash.view",
      },
      {
        id: "accounting-fixed-assets",
        number: "07",
        section: "Assets & Compliance",
        label: "Fixed Assets",
        to: "/finance/fixed-assets",
        icon: Building2,
        permission: "accounting.fixed_assets.view",
      },
      {
        id: "accounting-tax",
        number: "08",
        section: "Assets & Compliance",
        label: "VAT / Tax",
        to: "/finance/tax",
        icon: Calculator,
        permission: "accounting.tax.view",
      },
      {
        id: "accounting-budgeting",
        number: "09",
        section: "Assets & Compliance",
        label: "Budgeting",
        to: "/finance/budgeting",
        icon: FileSpreadsheet,
        permission: "accounting.budgeting.view",
      },
      {
        id: "accounting-period-close",
        number: "10",
        section: "Controls",
        label: "Period Close",
        to: "/finance/period-close",
        icon: LockKeyhole,
        permission: "accounting.period_close.view",
      },
      {
        id: "accounting-branch-consolidation",
        number: "11",
        section: "Controls",
        label: "Branch Consolidation",
        to: "/finance/branch-consolidation",
        icon: GitBranch,
        permission: "accounting.branch_consolidation.view",
      },
    ],
  },

  {
    id: "hrms",
    key: "hrms",
    order: 6,
    title: "Human Resources",
    shortTitle: "HRMS",
    description:
      "Manage employees, attendance, leave requests, payroll, salary history, certificates & letters, and document expiry.",
    icon: UserSquare2,
    path: "/hrms",
    landingPath: "/hrms/employees",
    color: "violet",
    permissionModule: "hrms",
    items: [
      {
        id: "hrms-employees",
        label: "Employees",
        to: "/hrms/employees",
        icon: UserSquare2,
        permission: "hrms.employees.view",
      },
      {
        id: "hrms-attendance",
        label: "Attendance",
        to: "/hrms/attendance",
        icon: CalendarCheck,
        permission: "hrms.attendance.view",
      },
      {
        id: "hrms-leaves",
        label: "Leave Requests",
        to: "/hrms/leaves",
        icon: CalendarDays,
        permission: "hrms.leaves.view",
      },
      {
        id: "hrms-payroll",
        label: "Payroll",
        to: "/hrms/payroll",
        icon: Banknote,
        permission: "hrms.payroll.view",
      },
      {
        id: "hrms-salary-history",
        label: "Salary Revision",
        to: "/hrms/salary-history",
        icon: History,
        permission: "hrms.salary_history.view",
      },
      {
        id: "hrms-certificates-letters",
        to: "/hrms/certificates-letters",
        label: "Certificates & Letters",
        icon: FileBadge2,
        adminOnly: true,
      },
      {
        id: "hrms-document-expiry",
        label: "Document Expiry",
        to: "/hrms/document-expiry",
        icon: ShieldAlert,
        permission: "hrms.documents.view",
      },
    ],
  },

  {
    id: "fleet",
    key: "fleet",
    order: 7,
    title: "Fleet Management",
    shortTitle: "Fleet",
    description:
      "Manage company vehicles, checkouts, returns, mileage, drivers, expenses, and trip logs.",
    icon: CarFront,
    path: "/fleet",
    landingPath: "/fleet",
    color: "cyan",
    permissionModule: "fleet",
    items: [
      {
        id: "fleet-overview",
        label: "Overview",
        to: "/fleet",
        icon: LayoutDashboard,
        permission: "fleet.dashboard.view",
      },
      {
        id: "fleet-vehicles",
        label: "Vehicles",
        to: "/fleet/vehicles",
        icon: CarFront,
        permission: "fleet.vehicles.view",
      },
      {
        id: "fleet-movements",
        label: "Checkout & Return",
        to: "/fleet/checkout",
        icon: CarFront,
        permission: "fleet.trips.create",
      },
      {
        id: "fleet-trip-logs",
        label: "Trip Logs",
        to: "/fleet/trips",
        icon: History,
        permission: "fleet.trips.view",
      },
    ],
  },

  {
    id: "reports",
    key: "reports",
    order: 7,
    title: "Reports",
    shortTitle: "Reports",
    description:
      "View and export sales, purchase, inventory, HRMS, accounting, and business reports.",
    icon: BarChart3,
    path: "/reports",
    landingPath: "/reports/dashboard",
    color: "orange",
    permissionModule: "reports",
    items: [
      {
        id: "reports-dashboard",
        label: "Dashboard Reports",
        to: "/reports/dashboard",
        icon: BarChart3,
        permission: "reports.dashboard.view",
      },
      {
        id: "reports-sales",
        label: "Sales Reports",
        to: "/reports/sales",
        icon: FileText,
        permission: "reports.sales.view",
      },
      {
        id: "reports-purchases",
        label: "Purchase Reports",
        to: "/reports/purchases",
        icon: PackagePlus,
        permission: "reports.purchases.view",
      },
      {
        id: "reports-inventory",
        label: "Inventory Reports",
        to: "/reports/inventory",
        icon: Boxes,
        permission: "reports.inventory.view",
      },
      {
        id: "reports-hrms",
        label: "HRMS Reports",
        to: "/reports/hrms",
        icon: UserSquare2,
        permission: "reports.hrms.view",
      },
      {
        id: "reports-finance",
        label: "Finance Reports",
        to: "/reports/finance",
        icon: BadgeDollarSign,
        permission: "reports.finance.view",
      },
    ],
  },

  {
    id: "recovery",
    key: "recovery",
    order: 8,
    title: "Recovery Centre",
    shortTitle: "Recovery",
    description:
      "Recover deleted ERP records, review recovery activity, and control retention and permanent deletion.",
    icon: RotateCcw,
    path: "/recovery-centre",
    landingPath: "/recovery-centre",
    color: "amber",
    adminOnly: true,
    items: [
      {
        id: "recovery-centre",
        label: "Recovery Centre",
        to: "/recovery-centre",
        icon: RotateCcw,
        adminOnly: true,
        permission: "settings.recovery.view",
      },
    ],
  },

  {
    id: "settings",
    key: "settings",
    order: 9,
    title: "Settings",
    shortTitle: "Settings",
    description:
      "Configure branches, users, roles, permissions, audit logs, and system preferences.",
    icon: Settings,
    path: "/settings",
    landingPath: "/settings/users-roles",
    color: "slate",
    permissionModule: "settings",
    items: [
      {
        id: "settings-branches",
        label: "Branches",
        to: "/branches",
        icon: Building2,
        permission: "settings.branches.view",
      },
      {
        id: "settings-users-roles",
        label: "Users, Roles & Permissions",
        to: "/settings/users-roles",
        icon: UserCog,
        permission: "settings.roles.view",
      },
      {
        id: "settings-audit-logs",
        label: "Audit Logs",
        to: "/audit-logs",
        icon: ShieldAlert,
        permission: "settings.audit_logs.view",
      },
      {
        id: "settings-record-history",
        label: "Record History",
        to: "/record-history",
        icon: ShieldAlert,
        permission: "settings.record_history.view",
      },
      {
        id: "settings-system",
        label: "System Settings",
        to: "/settings",
        icon: Settings,
        permission: "settings.settings.view",
      },
    ],
  },

  {
    id: "website",
    key: "website",
    order: 10,
    title: "Website",
    shortTitle: "Website",
    description: "Open the official Ghazatech website in a new browser tab.",
    icon: Globe2,
    externalUrl: "https://www.ghazatech.com/",
    color: "teal",
    items: [],
  },
];

export const getUserRoleCode = (user) => {
  const role =
    user?.role?.code ||
    user?.role_detail?.code ||
    user?.role_code ||
    user?.role?.name ||
    user?.role_name ||
    "";

  const normalized = String(role).trim().toUpperCase().replace(/\s+/g, "_");

  if (normalized === "SUPER_ADMIN" || normalized === "ADMINISTRATOR") {
    return "ADMIN";
  }

  if (normalized === "BRANCH_MANAGER" || normalized === "BRANCHMANAGER") {
    return "BM";
  }

  return normalized;
};

export const isAdministrator = (user) => isAdmin(user);

export const canAccessNavigationItem = (item, user) => {
  if (!item || !user) return false;
  // My Dashboard is a workspace for every authenticated user, not a grant.
  if (item.to === "/dashboard") return true;
  // Every other sidebar item must have an explicit view permission.
  // Do not use role names to grant or deny ordinary navigation access.
  if (item.adminOnly && !isAdmin(user)) return false;
  return Boolean(item.permission && hasPermission(user, item.permission));
};

export const getVisibleModules = (user) =>
  modules
    .filter((module) => {
      if (isAdministrator(user)) {
        return true;
      }

      if (module.adminOnly) {
        return false;
      }

      if (
        module.permissionModule &&
        !canAccessModule(user, module.permissionModule)
      ) {
        return false;
      }

      return true;
    })
    .map((module) => ({
      ...module,

      items: Array.isArray(module.items)
        ? module.items.filter((item) => canAccessNavigationItem(item, user))
        : [],
    }))
    .filter((module) =>
      Boolean(
        module.items.length || module.id === "dashboard",
      ),
    )
    .sort(
      (first, second) => Number(first.order || 0) - Number(second.order || 0),
    );

export const getModuleTarget = (module, user) => {
  if (!module) {
    return "/dashboard";
  }

  if (module.externalUrl) {
    return module.externalUrl;
  }

  const visibleItems = Array.isArray(module.items)
    ? module.items.filter((item) => canAccessNavigationItem(item, user))
    : [];

  return (
    visibleItems[0]?.to || module.landingPath || module.path || "/dashboard"
  );
};

export const getModuleById = (moduleId) =>
  modules.find((module) => module.id === moduleId || module.key === moduleId) ||
  null;

export const getModuleByPath = (pathname = "") => {
  const safePath = typeof pathname === "string" ? pathname : "";

  if (!safePath) {
    return null;
  }

  if (safePath === "/dashboard") {
    return getModuleById("dashboard");
  }

  if (
    safePath === "/suppliers" ||
    safePath.startsWith("/suppliers/") ||
    safePath === "/shipments" ||
    safePath.startsWith("/shipments/") ||
    safePath.startsWith("/purchases/")
  ) {
    return getModuleById("purchase");
  }

  // Service & Repair has its own workspace, independent from Sales navigation.
  if (
    safePath === "/service-repairs" ||
    safePath.startsWith("/service-repairs/") ||
    safePath === "/sales/service" ||
    safePath.startsWith("/sales/service/")
  ) {
    return getModuleById("service-repairs");
  }

  if (
    safePath === "/customers" ||
    safePath.startsWith("/customers/") ||
    safePath.startsWith("/sales/")
  ) {
    return getModuleById("sales");
  }

  if (
    safePath === "/transfers" ||
    safePath.startsWith("/transfers/") ||
    safePath.startsWith("/inventory/")
  ) {
    return getModuleById("inventory");
  }

  if (safePath.startsWith("/finance/")) {
    return getModuleById("accounting");
  }

  if (safePath.startsWith("/hrms/")) {
    return getModuleById("hrms");
  }

  if (safePath.startsWith("/reports/")) {
    return getModuleById("reports");
  }

  if (
    safePath === "/branches" ||
    safePath.startsWith("/branches/") ||
    safePath === "/audit-logs" ||
    safePath === "/record-history" ||
    safePath.startsWith("/settings")
  ) {
    return getModuleById("settings");
  }

  return (
    modules.find((module) => {
      if (
        module.path &&
        (safePath === module.path || safePath.startsWith(`${module.path}/`))
      ) {
        return true;
      }

      return (module.items || []).some((item) => {
        const target = typeof item?.to === "string" ? item.to : "";

        return (
          target && (safePath === target || safePath.startsWith(`${target}/`))
        );
      });
    }) || null
  );
};

export const getNavigationItemByPath = (pathname = "") => {
  const safePath = typeof pathname === "string" ? pathname : "";

  if (!safePath) {
    return null;
  }

  const matches = modules
    .flatMap((module) =>
      (module.items || []).map((item) => ({
        module,
        item,
        target: typeof item?.to === "string" ? item.to : "",
      })),
    )
    .filter(
      ({ target }) =>
        target && (safePath === target || safePath.startsWith(`${target}/`)),
    )
    .sort((first, second) => second.target.length - first.target.length);

  return matches[0] || null;
};

export const getSidebarItemsForPath = (pathname, user) => {
  const module = getModuleByPath(pathname);

  if (!module) {
    return [];
  }

  return (module.items || []).filter((item) =>
    canAccessNavigationItem(item, user),
  );
};

export const openModule = (module, navigate, user) => {
  if (!module) {
    return;
  }

  if (module.externalUrl) {
    window.open(module.externalUrl, "_blank", "noopener,noreferrer");

    return;
  }

  navigate(getModuleTarget(module, user));
};

export default modules;

import type { NavModule, UserRole } from "../types/accounting";

export function isAdmin(role?: UserRole | null): boolean {
  return role === "Admin";
}

export function canManageAccounting(role?: UserRole | null): boolean {
  return role === "Admin" || role === "Accountant";
}

export function canOperateSalesPurchases(role?: UserRole | null): boolean {
  return role === "Admin" || role === "Accountant" || role === "Cashier";
}

export function canViewReports(role?: UserRole | null): boolean {
  return role === "Admin" || role === "Accountant" || role === "Viewer";
}

export function canAccessModule(role: UserRole | null | undefined, module: NavModule): boolean {
  if (!role) return false;
  switch (module) {
    case "command-centre":
      return true;
    case "sales":
    case "purchases":
    case "inventory":
    case "card-file":
      return true; // Viewer sees read-only lists; Cashier/Accountant/Admin can operate
    case "accounts":
    case "banking":
      return role !== "Cashier";
    case "reports":
      return canViewReports(role);
    case "settings":
      return role === "Admin" || role === "Accountant";
    default:
      return false;
  }
}

export function roleBadgeClasses(role: UserRole): string {
  switch (role) {
    case "Admin":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "Accountant":
      return "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30";
    case "Cashier":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "Viewer":
      return "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30";
  }
}

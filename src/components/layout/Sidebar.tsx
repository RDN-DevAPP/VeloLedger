import {
  LayoutDashboard,
  BookOpen,
  Landmark,
  TrendingUp,
  ShoppingBag,
  Package,
  Users,
  BarChart3,
  Settings,
} from "lucide-react";
import { canAccessModule } from "../../lib/rbac";
import { useI18n, type TranslationKey } from "../../lib/i18n";
import type { NavModule, UserRole } from "../../types/accounting";

interface SidebarProps {
  activeModule: NavModule;
  userRole: UserRole;
  onSelect: (module: NavModule) => void;
}

interface NavItem {
  id: NavModule;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
}

interface NavSection {
  idLabel: string;
  enLabel: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    idLabel: "UTAMA",
    enLabel: "MAIN",
    items: [{ id: "command-centre", labelKey: "nav.commandCentre", icon: LayoutDashboard }],
  },
  {
    idLabel: "OPERASIONAL",
    enLabel: "OPERATIONS",
    items: [
      { id: "sales", labelKey: "nav.sales", icon: TrendingUp },
      { id: "purchases", labelKey: "nav.purchases", icon: ShoppingBag },
      { id: "banking", labelKey: "nav.banking", icon: Landmark },
      { id: "accounts", labelKey: "nav.accounts", icon: BookOpen },
      { id: "inventory", labelKey: "nav.inventory", icon: Package },
      { id: "card-file", labelKey: "nav.cardFile", icon: Users },
    ],
  },
  {
    idLabel: "LAPORAN & SISTEM",
    enLabel: "REPORTS & SYSTEM",
    items: [
      { id: "reports", labelKey: "nav.reports", icon: BarChart3 },
      { id: "settings", labelKey: "nav.settings", icon: Settings },
    ],
  },
];

export function Sidebar({ activeModule, userRole, onSelect }: SidebarProps) {
  const { t, tr } = useI18n();

  return (
    <aside className="hidden lg:flex w-56 xl:w-60 shrink-0 bg-[#0F172A] text-slate-300 flex-col border-r border-slate-800/80 select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-800/80">
        <div className="w-9 h-9 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-sm shrink-0">
          <img
            src="/veloledger-logo.png"
            alt="VeloLedger Logo"
            className="w-full h-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <span className="text-white font-extrabold tracking-tight text-[15px] leading-none block">
            VeloLedger
          </span>
          <span className="text-[10px] font-medium uppercase tracking-widest text-[#10B981] mt-1 block truncate">
            {t("brand.subtitle")}
          </span>
        </div>
      </div>

      {/* Sectioned Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_SECTIONS.map((section) => {
          const visibleItems = section.items.filter((item) =>
            canAccessModule(userRole, item.id)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.enLabel}>
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                {tr(section.idLabel, section.enLabel)}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelect(item.id)}
                      className={`group relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-all ${
                        isActive
                          ? "bg-white/[0.11] text-white font-semibold shadow-sm ring-1 ring-white/10"
                          : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]"
                      }`}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-[#10B981]" />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive
                            ? "text-[#10B981]"
                            : "text-slate-400 group-hover:text-slate-200"
                        }`}
                      />
                      <span className="truncate">{t(item.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer status & copyright */}
      <div className="p-3.5 border-t border-slate-800/80 space-y-2.5">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800/90 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-400 truncate">
              {t("brand.engine")}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#10B981] shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              {t("brand.offlineReady")}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 font-financial">
            i64 Atomic Double-Entry
          </p>
        </div>
        <div className="px-1 flex items-center justify-between text-[10px] text-slate-500">
          <span className="font-semibold text-slate-400">VeloLedger v1.1.0</span>
          <span>© 2026 RDN-devApp</span>
        </div>
      </div>
    </aside>
  );
}

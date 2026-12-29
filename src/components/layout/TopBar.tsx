import {
  Calendar,
  Search,
  Filter,
  Sun,
  Moon,
  Keyboard,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { roleBadgeClasses } from "../../lib/rbac";
import { LanguageToggle, useI18n, type TranslationKey } from "../../lib/i18n";
import { SyncStatusPill } from "../SyncStatusPill";
import type { Company, NavModule, User } from "../../types/accounting";

interface TopBarProps {
  company: Company;
  activeModule: NavModule;
  currentUser: User;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenSearch: () => void;
  onOpenFindTransactions: () => void;
  onOpenShortcuts: () => void;
  onLogout: () => void;
  onSyncedData?: () => Promise<void> | void;
  onOpenSyncSettings?: () => void;
  onNotify?: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

const MODULE_TITLE_KEYS: Record<NavModule, TranslationKey> = {
  "command-centre": "nav.commandCentre",
  accounts: "nav.accounts",
  banking: "nav.banking",
  sales: "nav.sales",
  purchases: "nav.purchases",
  inventory: "nav.inventory",
  "card-file": "nav.cardFile",
  reports: "nav.reports",
  settings: "nav.settings",
};

export function TopBar({
  company,
  activeModule,
  currentUser,
  darkMode,
  onToggleDarkMode,
  onOpenSearch,
  onOpenFindTransactions,
  onOpenShortcuts,
  onLogout,
  onSyncedData,
  onOpenSyncSettings,
  onNotify,
}: TopBarProps) {
  const { t, tr } = useI18n();
  const activeTitle = t(MODULE_TITLE_KEYS[activeModule]);

  return (
    <header className="safe-pt bg-white border-b border-slate-200/80 px-3.5 sm:px-5 shrink-0">
      <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile Logo + Active Module / Desktop Breadcrumb */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="lg:hidden w-8 h-8 rounded-xl bg-[#0F172A] p-1 flex items-center justify-center shrink-0">
            <img
              src="/veloledger-logo.png"
              alt="VeloLedger"
              className="w-full h-full object-contain rounded-md bg-white p-0.5"
            />
          </div>
          <span className="text-xs font-semibold text-slate-400 truncate max-w-[160px] hidden lg:inline">
            {company.name}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0 hidden lg:inline" />
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[#0F172A] truncate leading-tight">
              {activeTitle}
            </h1>
            <p className="lg:hidden text-[10px] font-medium text-slate-400 truncate leading-tight">
              {company.name}
            </p>
          </div>
          <span className="hidden md:inline-flex items-center gap-1.5 ml-2 px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-slate-200/80 text-[11px] font-financial font-semibold text-slate-600 shrink-0">
            <Calendar className="w-3 h-3 text-[#D97706]" />
            {t("topbar.fy")} {company.fiscal_year}
          </span>
        </div>

        {/* Center: Prominent Command Palette Pill (Desktop/Tablet) */}
        <div className="flex-1 max-w-md hidden sm:flex justify-center">
          <button
            onClick={onOpenSearch}
            className="w-full max-w-sm flex items-center justify-between gap-3 px-3.5 py-2 rounded-full bg-[#F8FAFC] border border-slate-200/90 hover:border-slate-300 hover:bg-slate-100/70 transition-all text-slate-500 text-xs shadow-sm"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">
                {tr("Cari transaksi atau menu...", "Search transactions or menu...")}
              </span>
            </span>
            <kbd className="hidden lg:inline-block font-financial text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500 shrink-0">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Right: Live Sync Pill + Utilities + User Role Badge */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <SyncStatusPill
            onSyncedData={onSyncedData}
            onOpenSyncSettings={onOpenSyncSettings}
            onNotify={onNotify}
          />

          <button
            onClick={onOpenSearch}
            title={tr("Pencarian Cepat (Ctrl+K)", "Quick Search (Ctrl+K)")}
            aria-label="Quick Search"
            className="sm:hidden touch-target flex items-center justify-center rounded-xl bg-[#F8FAFC] border border-slate-200 text-slate-600"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenFindTransactions}
            title={t("topbar.findTooltip")}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 transition-all text-slate-700 text-xs font-semibold"
          >
            <Filter className="w-3.5 h-3.5 text-[#D97706]" />
            <span className="hidden xl:inline">{t("topbar.find")}</span>
          </button>

          <div className="hidden sm:block">
            <LanguageToggle compact />
          </div>

          <button
            onClick={onOpenShortcuts}
            title={t("topbar.shortcuts")}
            className="hidden lg:inline-flex p-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-600 transition-all"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            onClick={onToggleDarkMode}
            title={darkMode ? t("topbar.lightMode") : t("topbar.darkMode")}
            aria-label="Toggle Theme"
            className="touch-target sm:min-h-0 sm:min-w-0 p-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-600 transition-all flex items-center justify-center"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 text-[#0F172A]" />
            )}
          </button>

          <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
              <span className="hidden md:inline text-xs font-semibold text-[#0F172A] max-w-[90px] truncate">
                {currentUser.username}
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${roleBadgeClasses(
                  currentUser.role
                )}`}
              >
                {currentUser.role}
              </span>
            </div>
            <button
              onClick={onLogout}
              title={t("topbar.signOut")}
              className="hidden lg:inline-flex p-2 rounded-xl bg-white border border-slate-200/80 hover:border-rose-300 hover:text-[#E11D48] text-slate-500 transition-all"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

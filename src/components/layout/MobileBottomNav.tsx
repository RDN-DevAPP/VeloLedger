import { useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Plus,
  BarChart3,
  Menu,
  X,
  TrendingUp,
  ShoppingBag,
  Landmark,
  BookOpen,
  Package,
  Users,
  ShieldCheck,
  Settings,
  LogOut,
  FilePlus2,
  Filter,
  ChevronRight,
} from "lucide-react";
import {
  canAccessModule,
  canManageAccounting,
  canOperateSalesPurchases,
  canViewReports,
  roleBadgeClasses,
} from "../../lib/rbac";
import { LanguageToggle, useI18n } from "../../lib/i18n";
import type { NavModule, User } from "../../types/accounting";

interface MobileBottomNavProps {
  activeModule: NavModule;
  currentUser: User;
  companyName: string;
  onNavigate: (module: NavModule, subTab?: string) => void;
  onOpenFindTransactions: () => void;
  onLogout: () => void;
}

type SheetKind = null | "transactions" | "quick-add" | "menu";

export function MobileBottomNav({
  activeModule,
  currentUser,
  companyName,
  onNavigate,
  onOpenFindTransactions,
  onLogout,
}: MobileBottomNavProps) {
  const { t, tr } = useI18n();
  const [sheet, setSheet] = useState<SheetKind>(null);

  const role = currentUser.role;
  const allowOps = canOperateSalesPurchases(role);
  const allowAccounting = canManageAccounting(role);
  const allowReports = canViewReports(role);

  const go = (module: NavModule, subTab?: string) => {
    setSheet(null);
    onNavigate(module, subTab);
  };

  const isTxActive = ["sales", "purchases", "banking"].includes(activeModule);
  const isMenuActive = ["accounts", "inventory", "card-file", "settings"].includes(activeModule);

  return (
    <>
      {/* Backdrop + Bottom Sheets / Slide-over Drawer */}
      {sheet && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 bg-[#0F172A]/55 backdrop-blur-[2px] flex items-end justify-end"
          onClick={() => setSheet(null)}
        >
          {sheet === "transactions" && (
            <div
              className="w-full bg-white rounded-t-3xl border-t border-slate-200 p-5 safe-bottom-nav shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-1" />
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  {tr("Menu Transaksi", "Transactions Menu")}
                </h3>
                <button
                  onClick={() => setSheet(null)}
                  className="touch-target flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {canAccessModule(role, "sales") && (
                  <button
                    onClick={() => go("sales", "register")}
                    className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 text-left flex flex-col gap-2 active:scale-[0.98] transition-transform"
                  >
                    <span className="w-10 h-10 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center">
                      <TrendingUp className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#0F172A]">{t("nav.sales")}</p>
                      <p className="text-[11px] text-slate-500">
                        {tr("Faktur & Piutang", "Invoices & AR")}
                      </p>
                    </div>
                  </button>
                )}

                {canAccessModule(role, "purchases") && (
                  <button
                    onClick={() => go("purchases", "register")}
                    className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 text-left flex flex-col gap-2 active:scale-[0.98] transition-transform"
                  >
                    <span className="w-10 h-10 rounded-xl bg-amber-50 text-[#D97706] flex items-center justify-center">
                      <ShoppingBag className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#0F172A]">{t("nav.purchases")}</p>
                      <p className="text-[11px] text-slate-500">
                        {tr("Tagihan & Utang", "Bills & AP")}
                      </p>
                    </div>
                  </button>
                )}

                {canAccessModule(role, "banking") && (
                  <button
                    onClick={() => go("banking", "register")}
                    className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 text-left flex flex-col gap-2 active:scale-[0.98] transition-transform"
                  >
                    <span className="w-10 h-10 rounded-xl bg-slate-100 text-[#0F172A] flex items-center justify-center">
                      <Landmark className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#0F172A]">{t("nav.banking")}</p>
                      <p className="text-[11px] text-slate-500">
                        {tr("Kas & Rekonsiliasi", "Cash & Reconcile")}
                      </p>
                    </div>
                  </button>
                )}

                {canAccessModule(role, "accounts") && (
                  <button
                    onClick={() => go("accounts", "transaction-journal")}
                    className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 text-left flex flex-col gap-2 active:scale-[0.98] transition-transform"
                  >
                    <span className="w-10 h-10 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center">
                      <BookOpen className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#0F172A]">
                        {tr("Jurnal Transaksi", "Journal")}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {tr("Debit & Kredit", "Debit & Credit")}
                      </p>
                    </div>
                  </button>
                )}
              </div>

              <button
                onClick={() => {
                  setSheet(null);
                  onOpenFindTransactions();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
              >
                <Filter className="w-4 h-4 text-[#D97706]" />
                {tr("Cari Semua Transaksi", "Find Any Transaction")}
              </button>
            </div>
          )}

          {sheet === "quick-add" && (
            <div
              className="w-full bg-white rounded-t-3xl border-t border-slate-200 p-5 safe-bottom-nav shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-1" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">
                    {tr("Aksi Cepat", "Quick Action")}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {tr("Catat transaksi baru dalam satu ketukan.", "Record a new entry in one tap.")}
                  </p>
                </div>
                <button
                  onClick={() => setSheet(null)}
                  className="touch-target flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2">
                {allowOps && (
                  <button
                    onClick={() => go("sales", "enter")}
                    className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-3">
                      <TrendingUp className="w-5 h-5 text-[#10B981]" />
                      <div>
                        <p className="text-xs font-bold text-[#0F172A]">
                          {tr("+ Faktur Penjualan", "+ New Sales Invoice")}
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          {tr("Otomatis PPN & HPP perpetual", "Auto PPN & perpetual COGS")}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#10B981]" />
                  </button>
                )}

                {allowOps && (
                  <button
                    onClick={() => go("purchases", "enter")}
                    className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-between text-left"
                  >
                    <div className="flex items-center gap-3">
                      <ShoppingBag className="w-5 h-5 text-[#D97706]" />
                      <div>
                        <p className="text-xs font-bold text-[#0F172A]">
                          {tr("+ Tagihan Pembelian", "+ New Purchase Bill")}
                        </p>
                        <p className="text-[11px] text-amber-800">
                          {tr("Tambah stok & update harga rata-rata", "Restock & update avg cost")}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D97706]" />
                  </button>
                )}

                {allowAccounting && (
                  <>
                    <button
                      onClick={() => go("banking", "spend")}
                      className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-3">
                        <Landmark className="w-5 h-5 text-[#0F172A]" />
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">
                            {tr("+ Kas Keluar / Kas Masuk", "+ Spend / Receive Money")}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tr("Biaya operasional & penerimaan langsung", "Direct cash expenses or receipts")}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    <button
                      onClick={() => go("accounts", "record-journal")}
                      className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 flex items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-3">
                        <FilePlus2 className="w-5 h-5 text-[#10B981]" />
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">
                            {tr("+ Catat Jurnal Umum", "+ Record General Journal")}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tr("Entri Debit & Kredit manual", "Manual balanced entry")}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </>
                )}

                {!allowOps && !allowAccounting && (
                  <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-xs text-slate-500 text-center">
                    {tr(
                      "Akun Anda berstatus Viewer (hanya baca). Tidak ada aksi input yang tersedia.",
                      "Your role is read-only Viewer. No write actions are available."
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {sheet === "menu" && (
            <div
              className="h-full w-full max-w-[300px] bg-[#0F172A] text-slate-200 flex flex-col safe-pt safe-bottom-nav shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Brand Header */}
              <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white p-1.5 shrink-0">
                    <img
                      src="/veloledger-logo.png"
                      alt="VeloLedger"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-white leading-none">VeloLedger</p>
                    <p className="text-[10px] text-[#10B981] truncate mt-1">{companyName}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSheet(null)}
                  className="touch-target flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
                  aria-label="Close Menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* User Badge */}
              <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{currentUser.full_name}</p>
                  <p className="text-[10px] text-slate-400 font-financial">@{currentUser.username}</p>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${roleBadgeClasses(
                    currentUser.role
                  )}`}
                >
                  {currentUser.role}
                </span>
              </div>

              {/* Remaining Modules */}
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {tr("MODUL LAINNYA", "ALL MODULES")}
                </p>

                {canAccessModule(role, "accounts") && (
                  <button
                    onClick={() => go("accounts", "list")}
                    className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <BookOpen className="w-4 h-4 text-[#10B981]" />
                    {t("nav.accounts")}
                  </button>
                )}

                {canAccessModule(role, "inventory") && (
                  <button
                    onClick={() => go("inventory", "items")}
                    className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <Package className="w-4 h-4 text-[#D97706]" />
                    {t("nav.inventory")}
                  </button>
                )}

                {canAccessModule(role, "card-file") && (
                  <button
                    onClick={() => go("card-file")}
                    className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <Users className="w-4 h-4 text-sky-400" />
                    {t("nav.cardFile")}
                  </button>
                )}

                {allowAccounting && canAccessModule(role, "settings") && (
                  <button
                    onClick={() => go("settings", "auditor")}
                    className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                    Company Data Auditor
                  </button>
                )}

                {canAccessModule(role, "settings") && (
                  <button
                    onClick={() => go("settings", "tax-codes")}
                    className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <Settings className="w-4 h-4 text-slate-300" />
                    {t("nav.settings")}
                  </button>
                )}

                <div className="pt-3 mt-3 border-t border-slate-800 space-y-2 px-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">{tr("Bahasa", "Language")}</span>
                    <LanguageToggle compact />
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-slate-800 space-y-3">
                <button
                  onClick={() => {
                    setSheet(null);
                    onLogout();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold"
                >
                  <LogOut className="w-4 h-4" />
                  {t("topbar.signOut")}
                </button>
                <p className="text-center text-[10px] text-slate-500">
                  VeloLedger v1.1.0 · © 2026 RDN-devApp
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200/90 shadow-[0_-4px_18px_rgba(15,23,42,0.06)] safe-bottom-nav"
      >
        <div className="grid grid-cols-5 items-center px-1 pt-1.5 h-[58px]">
          {/* 1. Home */}
          <button
            onClick={() => go("command-centre")}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              activeModule === "command-centre" ? "text-[#10B981]" : "text-slate-500"
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Home</span>
          </button>

          {/* 2. Transaksi */}
          <button
            onClick={() => setSheet(sheet === "transactions" ? null : "transactions")}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              isTxActive || sheet === "transactions" ? "text-[#10B981]" : "text-slate-500"
            }`}
          >
            <ArrowLeftRight className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Transaksi</span>
          </button>

          {/* 3. + Highlighted Quick Action */}
          <div className="flex items-center justify-center">
            <button
              onClick={() => setSheet(sheet === "quick-add" ? null : "quick-add")}
              aria-label="Quick Add Transaction"
              className="w-12 h-12 -mt-4 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-white shadow-lg shadow-emerald-500/30 border-4 border-white flex items-center justify-center active:scale-95 transition-transform"
            >
              <Plus className={`w-6 h-6 transition-transform ${sheet === "quick-add" ? "rotate-45" : ""}`} />
            </button>
          </div>

          {/* 4. Laporan */}
          <button
            onClick={() => go("reports", "analysis")}
            disabled={!allowReports}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors disabled:opacity-35 ${
              activeModule === "reports" ? "text-[#10B981]" : "text-slate-500"
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Laporan</span>
          </button>

          {/* 5. Menu */}
          <button
            onClick={() => setSheet(sheet === "menu" ? null : "menu")}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              isMenuActive || sheet === "menu" ? "text-[#10B981]" : "text-slate-500"
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Menu</span>
          </button>
        </div>
      </nav>
    </>
  );
}

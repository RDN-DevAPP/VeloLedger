import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  FilePlus2,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Landmark,
  TrendingUp,
  ShoppingBag,
  Package,
  BarChart3,
  Lock,
  RefreshCw,
  Clock,
  Receipt,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatMoney, formatQty, todayIsoDate } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import {
  canManageAccounting,
  canOperateSalesPurchases,
  canViewReports,
  isAdmin,
} from "../../lib/rbac";
import type {
  Account,
  Card,
  Company,
  CompanyAuditReport,
  FinancialAnalytics,
  FiscalLock,
  FoundTransactionRow,
  Item,
  JournalEntryDetail,
  LinkedAccount,
  NavModule,
  OpeningBalanceSummary,
  Purchase,
  Sale,
  TaxCode,
  ToDoListSummary,
  User,
} from "../../types/accounting";

interface CommandCentreProps {
  company: Company;
  currentUser: User;
  accounts: Account[];
  taxCodes: TaxCode[];
  linkedAccounts: LinkedAccount[];
  cards: Card[];
  items: Item[];
  sales: Sale[];
  purchases: Purchase[];
  openingSummary: OpeningBalanceSummary | null;
  todoList: ToDoListSummary | null;
  onNavigate: (module: NavModule, subTab?: string) => void;
  onOpenFindTransactions: () => void;
}

export function CommandCentre({
  company,
  currentUser,
  accounts,
  sales,
  purchases,
  todoList,
  onNavigate,
  onOpenFindTransactions,
}: CommandCentreProps) {
  const { tr } = useI18n();
  const role = currentUser.role;
  const allowReports = canViewReports(role);
  const allowAccounting = canManageAccounting(role);
  const allowOps = canOperateSalesPurchases(role);
  const admin = isAdmin(role);

  const [analytics, setAnalytics] = useState<FinancialAnalytics | null>(null);
  const [auditReport, setAuditReport] = useState<CompanyAuditReport | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [locks, setLocks] = useState<FiscalLock[]>([]);
  const [recentTx, setRecentTx] = useState<FoundTransactionRow[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [inspectDetail, setInspectDetail] = useState<JournalEntryDetail | null>(null);

  const loadWidgets = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const [analyticsRes, lockList, recentList] = await Promise.all([
        api.getFinancialAnalytics(company.fiscal_year).catch(() => null),
        api.listFiscalLocks().catch(() => [] as FiscalLock[]),
        api
          .findTransactions({})
          .then((rows) => rows.slice(0, 7))
          .catch(() => [] as FoundTransactionRow[]),
      ]);
      setAnalytics(analyticsRes);
      setLocks(lockList);
      setRecentTx(recentList);

      if (allowReports) {
        const audit = await api.runCompanyDataAuditor(todayIsoDate()).catch(() => null);
        setAuditReport(audit);
      }
    } finally {
      setLoadingRecent(false);
    }
  }, [company.fiscal_year, allowReports]);

  useEffect(() => {
    loadWidgets();
  }, [loadWidgets, sales.length, purchases.length]);

  const handleRunQuickAudit = async () => {
    if (!allowReports) return;
    setAuditing(true);
    try {
      const audit = await api.runCompanyDataAuditor(todayIsoDate());
      setAuditReport(audit);
    } catch {
      // silent fallback
    } finally {
      setAuditing(false);
    }
  };

  const handleInspectTx = async (journalEntryId: number) => {
    try {
      const detail = await api.getJournalEntryDetail(journalEntryId);
      setInspectDetail(detail);
    } catch {
      // ignore
    }
  };

  // Row 1 Financial Pulse calculations
  const bankCashTotal = accounts
    .filter((a) => a.account_type === "Detail" && a.sub_type === "Bank")
    .reduce((sum, a) => sum + a.current_balance, 0);

  const openSalesCount = sales.filter(
    (s) => s.doc_type === "Invoice" && s.status === "Open"
  ).length;
  const openBillsCount = purchases.filter(
    (p) => p.doc_type === "Bill" && p.status === "Open"
  ).length;

  const totalAr =
    analytics?.total_ar ??
    sales
      .filter((s) => s.status !== "Void" && s.journal_entry_id !== null)
      .reduce((sum, s) => {
        if (s.doc_type === "Invoice") return sum + Math.max(0, s.total_amount - s.amount_paid);
        if (s.doc_type === "CreditNote") return sum - s.total_amount;
        return sum;
      }, 0);

  const totalAp =
    analytics?.total_ap ??
    purchases
      .filter((p) => p.status !== "Void" && p.journal_entry_id !== null)
      .reduce((sum, p) => {
        if (p.doc_type === "Bill") return sum + Math.max(0, p.total_amount - p.amount_paid);
        if (p.doc_type === "DebitNote") return sum - p.total_amount;
        return sum;
      }, 0);

  const netProfitYtd = analytics?.net_profit_ytd ?? 0;
  const latestLockDate = locks.length > 0 ? locks[0].lock_date : null;

  // Guided Workflows (RBAC-filtered)
  const workflows = [
    {
      visible: allowOps,
      title: tr("+ Buat Faktur Penjualan", "+ Create Sales Invoice"),
      desc: tr(
        "Catat penjualan barang/jasa lengkap dengan PPN Keluaran & HPP otomatis.",
        "Record item or service sales with automated PPN & perpetual COGS."
      ),
      icon: TrendingUp,
      accent: "bg-emerald-50 text-[#10B981]",
      shortcut: "Ctrl+I",
      onClick: () => onNavigate("sales", "enter"),
    },
    {
      visible: allowOps,
      title: tr("+ Catat Pembelian", "+ Record Purchase Bill"),
      desc: tr(
        "Input tagihan pemasok untuk menambah stok & memperbarui HPP rata-rata.",
        "Enter supplier bills to replenish stock & update moving average cost."
      ),
      icon: ShoppingBag,
      accent: "bg-amber-50 text-[#D97706]",
      shortcut: "Ctrl+B",
      onClick: () => onNavigate("purchases", "enter"),
    },
    {
      visible: allowAccounting,
      title: tr("+ Kas Masuk / Keluar", "+ Spend / Receive Money"),
      desc: tr(
        "Catat biaya operasional harian atau penerimaan kas langsung di rekening.",
        "Record direct operating expenses or cash receipts on bank accounts."
      ),
      icon: Landmark,
      accent: "bg-slate-100 text-[#0F172A]",
      onClick: () => onNavigate("banking", "spend"),
    },
    {
      visible: allowAccounting,
      title: tr("+ Jurnal Umum", "+ General Journal"),
      desc: tr(
        "Entri debit & kredit manual untuk penyesuaian, akrual, atau penyusutan.",
        "Post balanced manual debit & credit entries for adjustments or accruals."
      ),
      icon: FilePlus2,
      accent: "bg-emerald-50 text-[#10B981]",
      shortcut: "Ctrl+J",
      onClick: () => onNavigate("accounts", "record-journal"),
    },
    {
      visible: allowAccounting,
      title: tr("+ Rekonsiliasi Bank", "+ Reconcile Bank"),
      desc: tr(
        "Cocokkan mutasi buku kas dengan rekening koran hingga selisih Rp 0,00.",
        "Match cash book entries against bank statements to zero variance."
      ),
      icon: ShieldCheck,
      accent: "bg-slate-100 text-[#0F172A]",
      onClick: () => onNavigate("banking", "reconcile"),
    },
    {
      visible: allowReports,
      title: tr("+ Buka Laporan", "+ Open Financial Reports"),
      desc: tr(
        "Tinjau Laba Rugi, Neraca, Arus Kas, Umur Piutang & ekspor Excel/PDF.",
        "View P&L, Balance Sheet, Cash Flow, Aging & export to Excel/PDF."
      ),
      icon: BarChart3,
      accent: "bg-emerald-50 text-[#10B981]",
      shortcut: "Ctrl+R",
      onClick: () => onNavigate("reports", "profit-loss"),
    },
  ].filter((w) => w.visible);

  const overdueInvoices = todoList?.overdue_invoices ?? [];
  const overdueBills = todoList?.overdue_bills ?? [];
  const lowStockItems = todoList?.low_stock_items ?? [];
  const totalAlerts = overdueInvoices.length + overdueBills.length + lowStockItems.length;

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Guided Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {tr(`Halo, ${currentUser.full_name}`, `Welcome back, ${currentUser.full_name}`)}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {tr(
              `Ringkasan kesehatan keuangan dan pintasan alur kerja harian untuk ${company.name}.`,
              `Live financial pulse and guided daily accounting workflows for ${company.name}.`
            )}
          </p>
        </div>

        {allowOps && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigate("purchases", "enter")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/80 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-all shadow-sm"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#D97706]" />
              {tr("+ Pembelian", "+ Purchase")}
            </button>
            <button
              onClick={() => onNavigate("sales", "enter")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] transition-all shadow-sm"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              {tr("+ Faktur Penjualan", "+ Sales Invoice")}
            </button>
          </div>
        )}
      </div>

      {/* 12-COLUMN GUIDED BENTO GRID */}
      <div className="grid grid-cols-12 gap-3 sm:gap-5">
        {/* ROW 1 — FINANCIAL PULSE (2x2 compact on mobile, 4-col on xl) */}
        <button
          onClick={() =>
            allowAccounting ? onNavigate("banking", "register") : onNavigate("accounts", "list")
          }
          className="col-span-6 xl:col-span-3 bento-card-interactive p-3.5 sm:p-5 text-left group min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
              {tr("Total Kas & Bank", "Cash & Bank")}
            </span>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-50 text-[#10B981] flex items-center justify-center shrink-0">
              <Landmark className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            className={`mt-2.5 sm:mt-3 text-right font-financial text-[13px] sm:text-xl font-bold tracking-tight truncate ${
              bankCashTotal >= 0 ? "text-[#10B981]" : "text-[#E11D48]"
            }`}
          >
            {formatMoney(bankCashTotal, company.currency_code)}
          </p>
          <p className="mt-1.5 sm:mt-2 text-[10px] sm:text-[11px] text-slate-400 flex items-center justify-between gap-1">
            <span className="truncate">{tr("Rekening aktif", "Active accounts")}</span>
            <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-300 group-hover:text-[#10B981] transition-colors shrink-0" />
          </p>
        </button>

        <button
          onClick={() => onNavigate("sales", "register")}
          className="col-span-6 xl:col-span-3 bento-card-interactive p-3.5 sm:p-5 text-left group min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
              {tr("Piutang (AR)", "Receivables")}
            </span>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-50 text-[#D97706] flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2.5 sm:mt-3 text-right font-financial text-[13px] sm:text-xl font-bold text-[#0F172A] tracking-tight truncate">
            {formatMoney(totalAr, company.currency_code)}
          </p>
          <p className="mt-1.5 sm:mt-2 text-[10px] sm:text-[11px] text-slate-400 flex items-center justify-between gap-1">
            <span className="font-financial truncate">
              {openSalesCount} {tr("faktur terbuka", "open inv.")}
            </span>
            <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-300 group-hover:text-[#D97706] transition-colors shrink-0" />
          </p>
        </button>

        <button
          onClick={() => onNavigate("purchases", "register")}
          className="col-span-6 xl:col-span-3 bento-card-interactive p-3.5 sm:p-5 text-left group min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
              {tr("Utang (AP)", "Payables")}
            </span>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-100 text-[#0F172A] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2.5 sm:mt-3 text-right font-financial text-[13px] sm:text-xl font-bold text-[#0F172A] tracking-tight truncate">
            {formatMoney(totalAp, company.currency_code)}
          </p>
          <p className="mt-1.5 sm:mt-2 text-[10px] sm:text-[11px] text-slate-400 flex items-center justify-between gap-1">
            <span className="font-financial truncate">
              {openBillsCount} {tr("tagihan terbuka", "open bill(s)")}
            </span>
            <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-300 group-hover:text-[#0F172A] transition-colors shrink-0" />
          </p>
        </button>

        <button
          onClick={() => (allowReports ? onNavigate("reports", "profit-loss") : undefined)}
          className={`col-span-6 xl:col-span-3 p-3.5 sm:p-5 text-left group min-w-0 ${
            allowReports ? "bento-card-interactive" : "bento-card cursor-default"
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
              {tr("Laba Bersih", "Net Profit")}
            </span>
            <span
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 ${
                netProfitYtd >= 0
                  ? "bg-emerald-50 text-[#10B981]"
                  : "bg-rose-50 text-[#E11D48]"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            className={`mt-2.5 sm:mt-3 text-right font-financial text-[13px] sm:text-xl font-bold tracking-tight truncate ${
              netProfitYtd >= 0 ? "text-[#10B981]" : "text-[#E11D48]"
            }`}
          >
            {formatMoney(netProfitYtd, company.currency_code)}
          </p>
          <p className="mt-1.5 sm:mt-2 text-[10px] sm:text-[11px] text-slate-400 flex items-center justify-between gap-1">
            <span className="font-financial truncate">
              {tr(`YTD FY ${company.fiscal_year}`, `YTD FY ${company.fiscal_year}`)}
            </span>
            {allowReports && (
              <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-300 group-hover:text-[#10B981] transition-colors shrink-0" />
            )}
          </p>
        </button>

        {/* ROW 2 — GUIDED WORKFLOWS (8 cols) + SYSTEM HEALTH & AUDITOR (4 cols) */}
        <section className="col-span-12 lg:col-span-8 bento-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#10B981]" />
                {tr("Aksi Cepat Terpandu", "Guided Quick Workflows")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  "Pilih tugas akuntansi yang ingin Anda kerjakan sekarang.",
                  "Choose a daily accounting workflow to get started immediately."
                )}
              </p>
            </div>
            <button
              onClick={onOpenFindTransactions}
              className="text-xs font-semibold text-slate-500 hover:text-[#0F172A] transition-colors"
            >
              {tr("Cari Transaksi →", "Find Transactions →")}
            </button>
          </div>

          {workflows.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-6 text-center">
              <p className="text-xs text-slate-500">
                {tr(
                  "Akun Anda memiliki akses baca (Viewer). Gunakan menu Laporan untuk melihat & mengekspor data keuangan.",
                  "Your account has read-only Viewer access. Open Reports to inspect and export financial statements."
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {workflows.map((wf) => {
                const Icon = wf.icon;
                return (
                  <button
                    key={wf.title}
                    onClick={wf.onClick}
                    className="group text-left p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 hover:bg-white hover:border-slate-300 hover:shadow-sm transition-all flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${wf.accent}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      {wf.shortcut && (
                        <kbd className="font-financial text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-400">
                          {wf.shortcut}
                        </kbd>
                      )}
                    </div>
                    <div>
                      <p className="text-[13px] font-bold text-[#0F172A] group-hover:text-[#10B981] transition-colors">
                        {wf.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{wf.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Bento: System Health, Auditor & Period Lock */}
        <section className="col-span-12 lg:col-span-4 bento-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                {tr("Integritas & Status", "System Health & Auditor")}
              </h3>
              {allowReports && (
                <button
                  onClick={handleRunQuickAudit}
                  disabled={auditing}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981] hover:text-[#059669] disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${auditing ? "animate-spin" : ""}`} />
                  {tr("Jalankan Audit", "Run Audit")}
                </button>
              )}
            </div>

            {allowReports && auditReport ? (
              <div
                className={`rounded-xl border p-4 ${
                  auditReport.overall_status === "Pass"
                    ? "bg-emerald-50/70 border-emerald-200/90"
                    : auditReport.overall_status === "Warning"
                      ? "bg-amber-50/70 border-amber-200/90"
                      : "bg-rose-50/70 border-rose-200/90"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {auditReport.overall_status === "Pass" ? (
                      <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    ) : auditReport.overall_status === "Warning" ? (
                      <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#E11D48]" />
                    )}
                    <span className="text-xs font-bold text-[#0F172A]">
                      {auditReport.overall_status === "Pass"
                        ? tr("Buku Besar Sehat", "Ledger Verified")
                        : auditReport.overall_status === "Warning"
                          ? tr("Perlu Perhatian", "Attention Needed")
                          : tr("Selisih Terdeteksi", "Variance Detected")}
                    </span>
                  </div>
                  <span className="font-financial text-xs font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[#0F172A]">
                    {auditReport.pass_count}/6 {tr("Lulus", "Pass")}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  {auditReport.overall_status === "Pass"
                    ? tr(
                        "Neraca Saldo, Neraca, Piutang, Utang, dan Persediaan 100% seimbang.",
                        "Trial Balance, Balance Sheet, AR/AP & Inventory are 100% reconciled."
                      )
                    : tr(
                        `${auditReport.warning_count} peringatan, ${auditReport.error_count} error ditemukan.`,
                        `${auditReport.warning_count} warning(s), ${auditReport.error_count} error(s) found.`
                      )}
                </p>
                {allowAccounting && (
                  <button
                    onClick={() => onNavigate("settings", "auditor")}
                    className="mt-3 text-[11px] font-semibold text-[#0F172A] hover:text-[#10B981] inline-flex items-center gap-1"
                  >
                    {tr("Buka Company Data Auditor →", "Open Company Data Auditor →")}
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  {tr("Brankas SQLite Aktif", "SQLite Vault Active")}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  {tr(
                    "Mesin double-entry i64 aktif dan siap mencatat transaksi secara atomik.",
                    "i64 atomic double-entry engine active and ready for transactions."
                  )}
                </p>
              </div>
            )}
          </div>

          {/* Active Period Lock Status */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#D97706]" />
                {tr("Kunci Periode (Lock Date)", "Active Period Lock")}
              </span>
              {latestLockDate ? (
                <span className="font-financial text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-[#D97706] border border-amber-200">
                  ≤ {latestLockDate}
                </span>
              ) : (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#10B981] border border-emerald-200">
                  {tr("Terbuka", "Open")}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {latestLockDate
                ? tr(
                    `Transaksi pada atau sebelum ${latestLockDate} terkunci dari perubahan & void.`,
                    `Postings and voids on or before ${latestLockDate} are locked.`
                  )
                : tr(
                    "Belum ada tanggal kunci periode yang diaktifkan pada tahun buku ini.",
                    "No period lock date is currently enforced for this fiscal year."
                  )}
            </p>
            {admin && (
              <button
                onClick={() => onNavigate("settings", "year-end")}
                className="mt-2.5 text-[11px] font-semibold text-[#D97706] hover:underline"
              >
                {tr("Kelola Kunci & Tutup Buku →", "Manage Locks & Closing →")}
              </button>
            )}
          </div>
        </section>

        {/* ROW 3 — TO-DO & ALERTS (5 cols) + RECENT ACTIVITY (7 cols) */}
        <section className="col-span-12 lg:col-span-5 bento-card p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#D97706]" />
                {tr("Perlu Perhatian", "To-Do & Alerts")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  "Faktur/tagihan jatuh tempo dan peringatan stok minimum.",
                  "Overdue invoices/bills and low-stock inventory alerts."
                )}
              </p>
            </div>
            <span
              className={`font-financial text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                totalAlerts > 0
                  ? "bg-amber-50 text-[#D97706] border-amber-200"
                  : "bg-emerald-50 text-[#10B981] border-emerald-200"
              }`}
            >
              {totalAlerts}
            </span>
          </div>

          {totalAlerts === 0 ? (
            <div className="flex-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-6 flex flex-col items-center justify-center text-center">
              <CheckCircle2 className="w-8 h-8 text-[#10B981] mb-2" />
              <p className="text-xs font-bold text-[#0F172A]">
                {tr("Semua Terkendali!", "All Caught Up!")}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                {tr(
                  "Tidak ada piutang jatuh tempo, utang terlambat, atau persediaan di bawah batas minimum.",
                  "No overdue receivables, overdue bills, or low-stock items require action."
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-72 pr-1">
              {overdueInvoices.slice(0, 3).map((inv) => (
                <div
                  key={`ar-${inv.id}`}
                  className="rounded-xl bg-rose-50/60 border border-rose-200/80 px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {inv.doc_no}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-[#E11D48]">
                        +{inv.days_overdue}d
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">
                      {inv.card_name} ·{" "}
                      <span className="font-financial font-semibold text-[#E11D48]">
                        {formatMoney(inv.balance_due, company.currency_code)}
                      </span>
                    </p>
                  </div>
                  {allowOps && (
                    <button
                      onClick={() => onNavigate("sales", "receive-payments")}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-[#E11D48] hover:bg-rose-50 shrink-0"
                    >
                      {tr("Terima Pembayaran", "Receive")}
                    </button>
                  )}
                </div>
              ))}

              {overdueBills.slice(0, 3).map((bill) => (
                <div
                  key={`ap-${bill.id}`}
                  className="rounded-xl bg-rose-50/60 border border-rose-200/80 px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {bill.doc_no}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-[#E11D48]">
                        +{bill.days_overdue}d
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">
                      {bill.card_name} ·{" "}
                      <span className="font-financial font-semibold text-[#E11D48]">
                        {formatMoney(bill.balance_due, company.currency_code)}
                      </span>
                    </p>
                  </div>
                  {allowOps && (
                    <button
                      onClick={() => onNavigate("purchases", "pay-bills")}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-[#E11D48] hover:bg-rose-50 shrink-0"
                    >
                      {tr("Bayar Tagihan", "Pay Bill")}
                    </button>
                  )}
                </div>
              ))}

              {lowStockItems.slice(0, 4).map((it) => (
                <div
                  key={`stk-${it.item_id}`}
                  className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                      <span className="font-financial text-xs font-bold text-[#0F172A] truncate">
                        {it.item_code} · {it.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5 font-financial">
                      {tr("Sisa", "On hand")}: {formatQty(it.quantity_on_hand)} {it.unit} (Min{" "}
                      {formatQty(it.min_stock_level)})
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigate("inventory", "items")}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-[11px] font-semibold text-[#D97706] hover:bg-amber-50 shrink-0"
                  >
                    {tr("Cek Stok", "Check Stock")}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Bento: Recent Activity (7 cols) */}
        <section className="col-span-12 lg:col-span-7 bento-card p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#0F172A]" />
                {tr("Transaksi Terakhir", "Recent Activity")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  "Klik baris mana saja untuk meninjau rincian jurnal Debit & Kredit.",
                  "Click any posted entry to inspect its balanced Debit & Credit lines."
                )}
              </p>
            </div>
            {allowAccounting && (
              <button
                onClick={() => onNavigate("accounts", "transaction-journal")}
                className="text-xs font-semibold text-[#10B981] hover:text-[#059669]"
              >
                {tr("Lihat Semua →", "View All →")}
              </button>
            )}
          </div>

          {loadingRecent ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {tr("Memuat transaksi terbaru...", "Loading recent entries...")}
            </div>
          ) : recentTx.length === 0 ? (
            <div className="flex-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-6 flex flex-col items-center justify-center text-center">
              <BookOpen className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-[#0F172A]">
                {tr("Belum Ada Transaksi Tercatat", "No Posted Transactions Yet")}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                {tr(
                  "Mulai dengan mencatat faktur penjualan, tagihan pembelian, atau jurnal umum pertama Anda.",
                  "Start by recording your first sales invoice, purchase bill, or general journal entry."
                )}
              </p>
              {allowOps && (
                <button
                  onClick={() => onNavigate("sales", "enter")}
                  className="mt-3 px-3.5 py-1.5 rounded-xl bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669]"
                >
                  {tr("+ Buat Faktur Pertama", "+ Create First Invoice")}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Stacked Activity Cards */}
              <div className="md:hidden space-y-2.5">
                {recentTx.map((tx) => (
                  <button
                    key={`m-${tx.journal_entry_id}`}
                    onClick={() => handleInspectTx(tx.journal_entry_id)}
                    className="w-full text-left p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80 active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                    <span className="font-financial text-xs font-bold text-[#0F172A] truncate">
                      {tx.journal_no}
                    </span>
                    <span
                      className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        tx.status === "Posted"
                          ? "bg-emerald-50 text-[#10B981]"
                          : "bg-rose-50 text-[#E11D48]"
                      }`}
                    >
                      {tx.status === "Posted" ? tr("Terposting", "Posted") : tr("Dibatalkan", "Void")}
                    </span>
                        </div>
                        <p className="text-xs font-medium text-slate-700 truncate mt-1">
                          {tx.memo || tx.source_module}
                        </p>
                        <p className="text-[11px] text-slate-400 font-financial mt-0.5">
                          {tx.date}
                          {tx.card_name ? ` · ${tx.card_name}` : ""}
                        </p>
                      </div>
                      <span className="font-financial text-xs font-bold text-[#0F172A] whitespace-nowrap shrink-0">
                        {formatMoney(tx.total_amount, company.currency_code)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Desktop / Tablet Table */}
              <div className="hidden md:block overflow-x-auto -mx-2 px-2">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-slate-400 text-[11px]">
                      <th className="text-left pb-2.5 font-semibold">{tr("Tanggal", "Date")}</th>
                      <th className="text-left pb-2.5 font-semibold">{tr("No. Bukti", "Doc No")}</th>
                      <th className="text-left pb-2.5 font-semibold">
                        {tr("Keterangan", "Memo / Contact")}
                      </th>
                      <th className="text-left pb-2.5 font-semibold">{tr("Status", "Status")}</th>
                      <th className="text-right pb-2.5 font-semibold">{tr("Nominal", "Amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentTx.map((tx) => (
                      <tr
                        key={tx.journal_entry_id}
                        onClick={() => handleInspectTx(tx.journal_entry_id)}
                        className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 pr-2 font-financial text-slate-500 whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-2.5 pr-2 font-financial font-bold text-[#0F172A] whitespace-nowrap">
                          {tx.journal_no}
                        </td>
                        <td className="py-2.5 pr-2 max-w-[200px]">
                          <p className="font-medium text-slate-700 truncate">
                            {tx.memo || tx.source_module}
                          </p>
                          {tx.card_name && (
                            <p className="text-[10px] text-slate-400 truncate">{tx.card_name}</p>
                          )}
                        </td>
                        <td className="py-2.5 pr-2 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              tx.status === "Posted"
                                ? "bg-emerald-50 text-[#10B981]"
                                : "bg-rose-50 text-[#E11D48]"
                            }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-financial font-bold text-[#0F172A] whitespace-nowrap">
                          {formatMoney(tx.total_amount, company.currency_code)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Quick Inspect Journal Modal */}
      {inspectDetail && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectDetail(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div>
                <p className="font-financial text-sm font-bold">{inspectDetail.entry.journal_no}</p>
                <p className="text-[11px] text-slate-400">
                  {inspectDetail.entry.date} · {inspectDetail.entry.source_module}
                  {inspectDetail.entry.reference_no ? ` · Ref ${inspectDetail.entry.reference_no}` : ""}
                </p>
              </div>
              <button
                onClick={() => setInspectDetail(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-x-auto">
              {inspectDetail.entry.memo && (
                <p className="text-xs text-slate-600 mb-3">{inspectDetail.entry.memo}</p>
              )}
              <table className="w-full min-w-[340px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 font-semibold">{tr("Akun", "Account")}</th>
                    <th className="text-right py-2 font-semibold">Debit</th>
                    <th className="text-right py-2 font-semibold">{tr("Kredit", "Credit")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspectDetail.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2">
                        <span className="font-financial font-bold text-[#0F172A] mr-2">
                          {l.account_code}
                        </span>
                        <span className="text-slate-700">{l.account_name}</span>
                      </td>
                      <td className="py-2 text-right font-financial font-semibold text-[#0F172A]">
                        {l.debit > 0 ? formatMoney(l.debit, company.currency_code) : "—"}
                      </td>
                      <td className="py-2 text-right font-financial font-semibold text-[#0F172A]">
                        {l.credit > 0 ? formatMoney(l.credit, company.currency_code) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

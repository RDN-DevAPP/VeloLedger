import { useCallback, useEffect, useState } from "react";
import { api, extractErrorMessage, isTauriRuntime } from "./lib/api";
import { todayIsoDate } from "./lib/currency";
import { canAccessModule, canManageAccounting, canOperateSalesPurchases, canViewReports } from "./lib/rbac";
import { useI18n } from "./lib/i18n";
import { LoginScreen } from "./components/auth/LoginScreen";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { MobileBottomNav } from "./components/layout/MobileBottomNav";
import { QuickSearchModal } from "./components/layout/QuickSearchModal";
import { FindTransactionsModal } from "./components/layout/FindTransactionsModal";
import { ShortcutsModal } from "./components/common/ShortcutsModal";
import { CompanySetupWizard } from "./components/wizard/CompanySetupWizard";
import { CommandCentre } from "./components/dashboard/CommandCentre";
import { AccountsModule } from "./components/accounts/AccountsModule";
import { BankingModule } from "./components/banking/BankingModule";
import { SalesModule } from "./components/sales/SalesModule";
import { PurchasesModule } from "./components/purchases/PurchasesModule";
import { InventoryModule } from "./components/inventory/InventoryModule";
import { CardFileModule } from "./components/cards/CardFileModule";
import { ReportsModule } from "./components/reports/ReportsModule";
import { SettingsModule, type SettingsTab } from "./components/settings/SettingsModule";
import { ToastContainer, type ToastMessage } from "./components/common/Toast";
import type {
  Account,
  AccountsSubTab,
  BankingSubTab,
  Card,
  Company,
  Currency,
  InventorySubTab,
  Item,
  LinkedAccount,
  NavModule,
  OpeningBalanceSummary,
  Purchase,
  PurchasesSubTab,
  ReportSubTab,
  Sale,
  SalesSubTab,
  TaxCode,
  ToDoListSummary,
  User,
} from "./types/accounting";

export function App() {
  const { tr } = useI18n();
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [taxCodes, setTaxCodes] = useState<TaxCode[]>([]);
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccount[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [openingSummary, setOpeningSummary] = useState<OpeningBalanceSummary | null>(null);
  const [todoList, setTodoList] = useState<ToDoListSummary | null>(null);

  const [activeModule, setActiveModule] = useState<NavModule>("command-centre");
  const [accountsSubTab, setAccountsSubTab] = useState<AccountsSubTab>("list");
  const [bankingSubTab, setBankingSubTab] = useState<BankingSubTab>("spend");
  const [salesSubTab, setSalesSubTab] = useState<SalesSubTab>("enter");
  const [purchasesSubTab, setPurchasesSubTab] = useState<PurchasesSubTab>("enter");
  const [inventorySubTab, setInventorySubTab] = useState<InventorySubTab>("items");
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>("analysis");
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsTab>("tax-codes");

  const [searchOpen, setSearchOpen] = useState(false);
  const [findTxOpen, setFindTxOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("veloledger_theme") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("veloledger_theme", darkMode ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [darkMode]);

  const notify = useCallback(
    (type: ToastMessage["type"], title: string, description?: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const refreshLedgerData = useCallback(async () => {
    const [
      accList,
      taxList,
      linkList,
      curList,
      cardList,
      itemList,
      saleList,
      purchList,
      summary,
      todos,
    ] = await Promise.all([
      api.listAccounts(),
      api.listTaxCodes(),
      api.listLinkedAccounts(),
      api.listCurrencies(),
      api.listCards(),
      api.listItems(),
      api.listSales(),
      api.listPurchases(),
      api.getOpeningBalanceSummary(),
      api.getToDoList(todayIsoDate()),
    ]);
    setAccounts(accList);
    setTaxCodes(taxList);
    setLinkedAccounts(linkList);
    setCurrencies(curList);
    setCards(cardList);
    setItems(itemList);
    setSales(saleList);
    setPurchases(purchList);
    setOpeningSummary(summary);
    setTodoList(todos);
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setBootError(null);
    try {
      const [activeCompany, sessionUser] = await Promise.all([
        api.getActiveCompany(),
        api.getCurrentUser(),
      ]);
      setCompany(activeCompany);
      setCurrentUser(sessionUser);
      if (activeCompany && sessionUser) {
        await refreshLedgerData();
      }
    } catch (err) {
      setBootError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [refreshLedgerData]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const handleNavigate = useCallback(
    (module: NavModule, subTab?: string) => {
      if (currentUser && !canAccessModule(currentUser.role, module)) {
        notify(
          "warning",
          tr("Akses Dibatasi", "Access Restricted"),
          tr(
            `Peran Anda (${currentUser.role}) tidak memiliki izin untuk membuka modul ini.`,
            `Your role (${currentUser.role}) does not have permission to open this module.`
          )
        );
        return;
      }
      setActiveModule(module);
      if (
        module === "accounts" &&
        (subTab === "list" ||
          subTab === "opening-balances" ||
          subTab === "record-journal" ||
          subTab === "transaction-journal")
      ) {
        setAccountsSubTab(subTab);
      }
      if (
        module === "banking" &&
        (subTab === "spend" ||
          subTab === "receive" ||
          subTab === "transfer" ||
          subTab === "register" ||
          subTab === "reconcile")
      ) {
        setBankingSubTab(subTab);
      }
      if (
        module === "sales" &&
        (subTab === "enter" || subTab === "receive-payments" || subTab === "register")
      ) {
        setSalesSubTab(subTab);
      }
      if (
        module === "purchases" &&
        (subTab === "enter" || subTab === "pay-bills" || subTab === "register")
      ) {
        setPurchasesSubTab(subTab);
      }
      if (
        module === "inventory" &&
        (subTab === "items" || subTab === "adjust" || subTab === "opname")
      ) {
        setInventorySubTab(subTab);
      }
      if (
        module === "reports" &&
        (subTab === "analysis" ||
          subTab === "profit-loss" ||
          subTab === "balance-sheet" ||
          subTab === "trial-balance" ||
          subTab === "cash-flow" ||
          subTab === "general-ledger" ||
          subTab === "ar-aging" ||
          subTab === "ap-aging" ||
          subTab === "inventory-valuation")
      ) {
        setReportSubTab(subTab);
      }
      if (
        module === "settings" &&
        (subTab === "tax-codes" ||
          subTab === "linked-accounts" ||
          subTab === "currencies" ||
          subTab === "company" ||
          subTab === "auditor" ||
          subTab === "backup" ||
          subTab === "year-end" ||
          subTab === "users" ||
          subTab === "audit-trail")
      ) {
        setSettingsSubTab(subTab);
      }
    },
    [currentUser, notify]
  );

  // Global Keyboard Shortcuts (Power-User Mode)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!company || !currentUser) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (searchOpen) setSearchOpen(false);
        if (findTxOpen) setFindTxOpen(false);
        if (shortcutsOpen) setShortcutsOpen(false);
        return;
      }

      if (!isTyping && e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "k") {
          e.preventDefault();
          setSearchOpen((prev) => !prev);
        } else if (e.shiftKey && key === "f") {
          e.preventDefault();
          setFindTxOpen((prev) => !prev);
        } else if (key === "/") {
          e.preventDefault();
          setShortcutsOpen((prev) => !prev);
        } else if (key === "j" && !e.shiftKey) {
          e.preventDefault();
          if (canManageAccounting(currentUser.role)) {
            handleNavigate("accounts", "record-journal");
          } else {
            notify(
              "warning",
              tr("Akses Dibatasi", "Access Restricted"),
              tr(
                "Jurnal Umum memerlukan peran Accountant atau Admin.",
                "General Journal requires Accountant or Admin role."
              )
            );
          }
        } else if (key === "i" && !e.shiftKey) {
          e.preventDefault();
          if (canOperateSalesPurchases(currentUser.role)) {
            handleNavigate("sales", "enter");
          } else {
            notify(
              "warning",
              tr("Akun Hanya-Baca", "Read-Only Role"),
              tr(
                "Akun Viewer tidak dapat membuat faktur penjualan.",
                "Viewer accounts cannot create invoices."
              )
            );
          }
        } else if (key === "b" && !e.shiftKey) {
          e.preventDefault();
          if (canOperateSalesPurchases(currentUser.role)) {
            handleNavigate("purchases", "enter");
          } else {
            notify(
              "warning",
              tr("Akun Hanya-Baca", "Read-Only Role"),
              tr(
                "Akun Viewer tidak dapat membuat tagihan pembelian.",
                "Viewer accounts cannot create purchase bills."
              )
            );
          }
        } else if (key === "r" && !e.shiftKey) {
          e.preventDefault();
          if (canViewReports(currentUser.role)) {
            handleNavigate("reports", "analysis");
          } else {
            notify(
              "warning",
              tr("Akses Dibatasi", "Access Restricted"),
              tr(
                "Laporan disembunyikan untuk akun Cashier.",
                "Reports are hidden for Cashier accounts."
              )
            );
          }
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [company, currentUser, searchOpen, findTxOpen, shortcutsOpen, handleNavigate, notify]);

  const handleLogout = async () => {
    try {
      await api.logoutUser();
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setActiveModule("command-centre");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 p-2 shadow-card flex items-center justify-center">
          <img src="/veloledger-logo.png" alt="VeloLedger" className="w-full h-full object-contain" />
        </div>
        <div className="text-center">
          <p className="text-sm font-bold text-[#0F172A]">
            {tr("Membuka Brankas VeloLedger...", "Opening VeloLedger Vault...")}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {tr("Menghubungkan ke database SQLite lokal", "Connecting to embedded SQLite database")}
          </p>
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-card">
          <h2 className="text-base font-bold text-[#0F172A]">
            {tr("Gagal Memulai VeloLedger", "Unable to Initialize VeloLedger")}
          </h2>
          <p className="text-sm text-rose-600 mt-2 leading-relaxed">{bootError}</p>
          {!isTauriRuntime() && (
            <p className="text-xs text-slate-500 mt-3 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 font-financial">
              {tr("Jalankan", "Run")}: npm run tauri dev
            </p>
          )}
          <button
            onClick={bootstrap}
            className="mt-4 px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
          >
            {tr("Coba Hubungkan Lagi", "Retry Connection")}
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          companyName={company?.name}
          onPaired={bootstrap}
          onAuthenticated={async (user) => {
            setCurrentUser(user);
            const active = await api.getActiveCompany();
            setCompany(active);
            if (active) {
              await refreshLedgerData();
            }
            notify(
              "success",
              tr(`Selamat datang kembali, ${user.full_name}`, `Welcome back, ${user.full_name}`),
              tr(`Masuk sebagai ${user.role}.`, `Signed in as ${user.role}.`)
            );
          }}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  if (!company) {
    return (
      <>
        <CompanySetupWizard
          onComplete={async (createdCompany) => {
            setCompany(createdCompany);
            await refreshLedgerData();
            notify(
              "success",
              tr("Pembukuan Perusahaan Siap", "Company Ledger Initialized"),
              tr(
                `${createdCompany.name} siap digunakan lengkap dengan Daftar Akun, Kode Pajak, dan Akun Tertaut.`,
                `${createdCompany.name} is ready with its Chart of Accounts, Tax Codes, and Linked Accounts.`
              )
            );
          }}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  return (
    <div className="h-screen flex overflow-hidden bg-[#F8FAFC]">
      <Sidebar
        activeModule={activeModule}
        userRole={currentUser.role}
        onSelect={(m) => handleNavigate(m)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar
          company={company}
          activeModule={activeModule}
          currentUser={currentUser}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenFindTransactions={() => setFindTxOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onLogout={handleLogout}
          onSyncedData={refreshLedgerData}
          onOpenSyncSettings={() => {
            setActiveModule("settings");
            setSettingsSubTab("sync");
          }}
          onNotify={notify}
        />

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-6">
          {activeModule === "command-centre" && (
            <CommandCentre
              company={company}
              currentUser={currentUser}
              accounts={accounts}
              taxCodes={taxCodes}
              linkedAccounts={linkedAccounts}
              cards={cards}
              items={items}
              sales={sales}
              purchases={purchases}
              openingSummary={openingSummary}
              todoList={todoList}
              onNavigate={handleNavigate}
              onOpenFindTransactions={() => setFindTxOpen(true)}
            />
          )}

          {activeModule === "accounts" && (
            <AccountsModule
              accounts={accounts}
              linkedAccounts={linkedAccounts}
              taxCodes={taxCodes}
              cards={cards}
              currencyCode={company.currency_code}
              initialTab={accountsSubTab}
              onRefresh={refreshLedgerData}
              onNotify={notify}
            />
          )}

          {activeModule === "banking" && (
            <BankingModule
              accounts={accounts}
              cards={cards}
              taxCodes={taxCodes}
              currencyCode={company.currency_code}
              initialTab={bankingSubTab}
              onRefresh={refreshLedgerData}
              onNotify={notify}
            />
          )}

          {activeModule === "sales" && (
            <SalesModule
              company={company}
              accounts={accounts}
              cards={cards}
              items={items}
              taxCodes={taxCodes}
              currencies={currencies}
              sales={sales}
              initialTab={salesSubTab}
              onRefresh={refreshLedgerData}
              onNotify={notify}
            />
          )}

          {activeModule === "purchases" && (
            <PurchasesModule
              company={company}
              accounts={accounts}
              cards={cards}
              items={items}
              taxCodes={taxCodes}
              currencies={currencies}
              purchases={purchases}
              initialTab={purchasesSubTab}
              onRefresh={refreshLedgerData}
              onNotify={notify}
            />
          )}

          {activeModule === "inventory" && (
            <InventoryModule
              items={items}
              accounts={accounts}
              taxCodes={taxCodes}
              currencyCode={company.currency_code}
              initialTab={inventorySubTab}
              onRefresh={refreshLedgerData}
              onNotify={notify}
            />
          )}

          {activeModule === "card-file" && (
            <CardFileModule
              cards={cards}
              currencyCode={company.currency_code}
              onRefresh={refreshLedgerData}
              onNotify={notify}
            />
          )}

          {activeModule === "reports" && (
            <ReportsModule
              company={company}
              accounts={accounts}
              initialTab={reportSubTab}
              onNotify={notify}
            />
          )}

          {activeModule === "settings" && (
            <SettingsModule
              company={company}
              currentUser={currentUser}
              accounts={accounts}
              taxCodes={taxCodes}
              linkedAccounts={linkedAccounts}
              currencies={currencies}
              initialTab={settingsSubTab}
              onCompanyUpdated={(updated) => setCompany(updated)}
              onRefresh={refreshLedgerData}
              onDatabaseReloaded={async () => {
                const reloaded = await api.getActiveCompany();
                setCompany(reloaded);
                if (reloaded) {
                  await refreshLedgerData();
                }
              }}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        activeModule={activeModule}
        currentUser={currentUser}
        companyName={company.name}
        onNavigate={handleNavigate}
        onOpenFindTransactions={() => setFindTxOpen(true)}
        onLogout={handleLogout}
      />

      <QuickSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        accounts={accounts}
        currencyCode={company.currency_code}
        onSelectAccount={() => {
          handleNavigate("accounts", "list");
        }}
        onNavigate={(m, sub) => handleNavigate(m, sub)}
      />

      <FindTransactionsModal
        isOpen={findTxOpen}
        onClose={() => setFindTxOpen(false)}
        accounts={accounts}
        cards={cards}
        currencyCode={company.currency_code}
      />

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;

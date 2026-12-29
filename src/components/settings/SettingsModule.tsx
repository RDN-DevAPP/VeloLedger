import { useEffect, useState } from "react";
import {
  Percent,
  Link2,
  Building2,
  ShieldCheck,
  Coins,
  Database,
  CalendarCheck2,
  Users,
  ScrollText,
  RefreshCw,
} from "lucide-react";
import { TaxCodesPanel } from "./TaxCodesPanel";
import { LinkedAccountsPanel } from "./LinkedAccountsPanel";
import { CompanyProfilePanel } from "./CompanyProfilePanel";
import { CompanyDataAuditor } from "./CompanyDataAuditor";
import { CurrenciesPanel } from "./CurrenciesPanel";
import { BackupRestorePanel } from "./BackupRestorePanel";
import { YearEndClosingPanel } from "./YearEndClosingPanel";
import { UsersPanel } from "./UsersPanel";
import { AuditTrailPanel } from "./AuditTrailPanel";
import { SyncSettingsPage } from "../../pages/SyncSettingsPage";
import { isAdmin } from "../../lib/rbac";
import { useI18n } from "../../lib/i18n";
import type { Account, Company, Currency, LinkedAccount, TaxCode, User } from "../../types/accounting";

export type SettingsTab =
  | "tax-codes"
  | "linked-accounts"
  | "currencies"
  | "company"
  | "auditor"
  | "backup"
  | "year-end"
  | "users"
  | "audit-trail"
  | "sync";

interface SettingsModuleProps {
  company: Company;
  currentUser: User;
  accounts: Account[];
  taxCodes: TaxCode[];
  linkedAccounts: LinkedAccount[];
  currencies: Currency[];
  initialTab?: SettingsTab;
  onCompanyUpdated: (company: Company) => void;
  onRefresh: () => Promise<void>;
  onDatabaseReloaded: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function SettingsModule({
  company,
  currentUser,
  accounts,
  taxCodes,
  linkedAccounts,
  currencies,
  initialTab = "tax-codes",
  onCompanyUpdated,
  onRefresh,
  onDatabaseReloaded,
  onNotify,
}: SettingsModuleProps) {
  const { t, tr } = useI18n();
  const admin = isAdmin(currentUser.role);
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const tabButton = (
    id: SettingsTab,
    label: string,
    Icon: typeof Percent,
    iconColor: string
  ) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
        tab === id
          ? "bg-white text-[#0F172A] shadow-sm"
          : "text-slate-600 hover:text-[#0F172A]"
      }`}
    >
      <Icon className={`w-3.5 h-3.5 ${iconColor}`} />
      {label}
    </button>
  );

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="bento-card p-4 sm:p-5 flex flex-col gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("settings.title")}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">{t("settings.subtitle")}</p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80 w-full max-w-full">
          {tabButton("tax-codes", t("settings.tabTax"), Percent, "text-[#D97706]")}
          {tabButton("linked-accounts", t("settings.tabLinked"), Link2, "text-[#10B981]")}
          {tabButton("currencies", t("settings.tabCurrencies"), Coins, "text-[#D97706]")}
          {tabButton("auditor", t("settings.tabAuditor"), ShieldCheck, "text-[#10B981]")}
          {tabButton("sync", tr("Sinkronisasi & Server", "Sync & Server"), RefreshCw, "text-[#10B981]")}
          {admin && tabButton("company", t("settings.tabCompany"), Building2, "text-[#0F172A]")}
          {admin && tabButton("backup", t("settings.tabBackup"), Database, "text-[#10B981]")}
          {admin && tabButton("year-end", t("settings.tabYearEnd"), CalendarCheck2, "text-[#D97706]")}
          {admin && tabButton("users", t("settings.tabUsers"), Users, "text-blue-600")}
          {admin && tabButton("audit-trail", t("settings.tabAudit"), ScrollText, "text-slate-600")}
        </div>
      </div>

      {tab === "tax-codes" && (
        <TaxCodesPanel
          taxCodes={taxCodes}
          accounts={accounts}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {tab === "linked-accounts" && (
        <LinkedAccountsPanel
          accounts={accounts}
          linkedAccounts={linkedAccounts}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {tab === "currencies" && (
        <CurrenciesPanel
          currencies={currencies}
          baseCurrencyCode={company.currency_code}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {tab === "company" && admin && (
        <CompanyProfilePanel
          company={company}
          onUpdated={onCompanyUpdated}
          onNotify={onNotify}
        />
      )}

      {tab === "auditor" && (
        <CompanyDataAuditor currencyCode={company.currency_code} onNotify={onNotify} />
      )}

      {tab === "sync" && (
        <SyncSettingsPage
          currentUser={currentUser}
          onRefreshData={onDatabaseReloaded}
          onNotify={onNotify}
        />
      )}

      {tab === "backup" && admin && (
        <BackupRestorePanel onDatabaseReloaded={onDatabaseReloaded} onNotify={onNotify} />
      )}

      {tab === "year-end" && admin && (
        <YearEndClosingPanel
          company={company}
          onCompanyUpdated={onCompanyUpdated}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {tab === "users" && admin && <UsersPanel onNotify={onNotify} />}

      {tab === "audit-trail" && admin && <AuditTrailPanel onNotify={onNotify} />}

      {/* About & Copyright Footer */}
      <div className="bento-card px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2.5">
          <img
            src="/veloledger-logo.png"
            alt="VeloLedger"
            className="w-5 h-5 object-contain rounded"
          />
          <span className="font-bold text-[#0F172A]">VeloLedger v1.2.0</span>
          <span className="text-slate-300">·</span>
          <span>{tr("Akuntansi Lintas Platform Offline-First", "Offline-First Cross-Platform Accounting")}</span>
        </div>
        <span className="font-medium text-slate-500">
          © 2026 RDN-devApp. All rights reserved.
        </span>
      </div>
    </div>
  );
}

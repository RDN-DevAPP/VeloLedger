import { useEffect, useState } from "react";
import { BookOpen, Scale, FilePlus2, ScrollText } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { useI18n } from "../../lib/i18n";
import { AccountModal } from "./AccountModal";
import { AccountsList } from "./AccountsList";
import { OpeningBalances } from "./OpeningBalances";
import { RecordJournalEntry } from "./RecordJournalEntry";
import { TransactionJournal } from "./TransactionJournal";
import type {
  Account,
  AccountClassification,
  AccountsSubTab,
  Card,
  LinkedAccount,
  OpeningBalanceSummary,
  TaxCode,
} from "../../types/accounting";

interface AccountsModuleProps {
  accounts: Account[];
  linkedAccounts: LinkedAccount[];
  taxCodes: TaxCode[];
  cards: Card[];
  currencyCode: string;
  initialTab?: AccountsSubTab;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function AccountsModule({
  accounts,
  linkedAccounts,
  taxCodes,
  cards,
  currencyCode,
  initialTab = "list",
  onRefresh,
  onNotify,
}: AccountsModuleProps) {
  const { t, tr } = useI18n();
  const [subTab, setSubTab] = useState<AccountsSubTab>(initialTab);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [defaultClass, setDefaultClass] = useState<AccountClassification>("Asset");
  const [journalRefreshTick, setJournalRefreshTick] = useState(0);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const handleOpenCreate = (cls: AccountClassification) => {
    setEditingAccount(null);
    setDefaultClass(cls);
    setModalOpen(true);
  };

  const handleOpenEdit = (account: Account) => {
    setEditingAccount(account);
    setDefaultClass(account.classification);
    setModalOpen(true);
  };

  const handleToggleActive = async (account: Account) => {
    try {
      const updated = await api.setAccountActive(account.id, !account.is_active);
      await onRefresh();
      onNotify(
        "success",
        updated.is_active
          ? tr("Akun Diaktifkan Kembali", "Account Reactivated")
          : tr("Akun Dinonaktifkan", "Account Deactivated"),
        `${updated.code} — ${updated.name}`
      );
    } catch (err) {
      onNotify("error", tr("Gagal Memperbarui Status", "Unable to Update Status"), extractErrorMessage(err));
    }
  };

  const handleDelete = async (account: Account) => {
    try {
      await api.deleteAccount(account.id);
      await onRefresh();
      onNotify(
        "success",
        tr("Akun Dihapus", "Account Deleted"),
        tr(`${account.code} — ${account.name} telah dihapus.`, `${account.code} — ${account.name} has been removed.`)
      );
    } catch (err) {
      onNotify("error", tr("Tidak Dapat Menghapus Akun", "Cannot Delete Account"), extractErrorMessage(err));
    }
  };

  const handleOpeningSaved = async (_summary: OpeningBalanceSummary) => {
    await onRefresh();
    onNotify(
      "success",
      tr("Saldo Awal Tersimpan", "Opening Balances Saved"),
      tr(
        "Seluruh saldo awal akun telah disimpan dan seimbang Rp 0,00.",
        "All account opening balances have been persisted and balanced to Rp 0,00."
      )
    );
  };

  const tabs: { id: AccountsSubTab; label: string; icon: typeof BookOpen; accent: string }[] = [
    { id: "list", label: t("accounts.tabList"), icon: BookOpen, accent: "text-[#10B981]" },
    { id: "opening-balances", label: t("accounts.tabOpening"), icon: Scale, accent: "text-[#D97706]" },
    { id: "record-journal", label: t("accounts.tabRecord"), icon: FilePlus2, accent: "text-[#10B981]" },
    { id: "transaction-journal", label: t("accounts.tabJournal"), icon: ScrollText, accent: "text-[#0F172A]" },
  ];

  const guidedSubtitle: Record<AccountsSubTab, string> = {
    list: tr(
      "Kelola struktur Daftar Akun (Header & Detail) standar MYOB untuk pembukuan perusahaan.",
      "Manage your MYOB-style Header and Detail Chart of Accounts structure."
    ),
    "opening-balances": tr(
      "Masukkan saldo awal setiap akun hingga selisih alokasi tepat Rp 0,00.",
      "Enter opening balances for detail accounts until amount left to allocate equals Rp 0,00."
    ),
    "record-journal": tr(
      "Buat entri jurnal umum berpasangan (Debit = Kredit) untuk penyesuaian atau akrual.",
      "Post balanced manual double-entry journals for adjustments or accruals."
    ),
    "transaction-journal": tr(
      "Telusuri seluruh jurnal terposting lintas modul, lihat rincian, atau lakukan Void.",
      "Inspect all posted ledger entries across modules or void eligible entries."
    ),
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Guided Bento Header & Sub-Navigation */}
      <div className="bento-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("accounts.title")}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">{guidedSubtitle[subTab]}</p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80 w-full lg:w-auto max-w-full">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  active
                    ? "bg-white text-[#0F172A] shadow-sm"
                    : "text-slate-600 hover:text-[#0F172A]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${t.accent}`} />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "list" && (
        <AccountsList
          accounts={accounts}
          linkedAccounts={linkedAccounts}
          taxCodes={taxCodes}
          currencyCode={currencyCode}
          onCreateNew={handleOpenCreate}
          onEdit={handleOpenEdit}
          onToggleActive={handleToggleActive}
          onDelete={handleDelete}
        />
      )}

      {subTab === "opening-balances" && (
        <OpeningBalances
          accounts={accounts}
          currencyCode={currencyCode}
          onSaved={handleOpeningSaved}
          onError={(msg) => onNotify("error", tr("Kesalahan Validasi", "Validation Error"), msg)}
        />
      )}

      {subTab === "record-journal" && (
        <RecordJournalEntry
          accounts={accounts}
          taxCodes={taxCodes}
          cards={cards}
          currencyCode={currencyCode}
          onRecorded={async (entry) => {
            await onRefresh();
            setJournalRefreshTick((n) => n + 1);
            onNotify(
              "success",
              tr("Jurnal Berhasil Diposting", "Journal Entry Posted"),
              tr(
                `${entry.journal_no} tercatat dan saldo akun telah diperbarui.`,
                `${entry.journal_no} recorded and account balances updated.`
              )
            );
          }}
          onNotify={onNotify}
        />
      )}

      {subTab === "transaction-journal" && (
        <TransactionJournal
          currencyCode={currencyCode}
          refreshTrigger={journalRefreshTick}
          onVoided={onRefresh}
          onNotify={onNotify}
        />
      )}

      <AccountModal
        isOpen={modalOpen}
        editingAccount={editingAccount}
        accounts={accounts}
        currencyCode={currencyCode}
        defaultClassification={defaultClass}
        onClose={() => setModalOpen(false)}
        onSaved={async (acc, isNew) => {
          await onRefresh();
          onNotify(
            "success",
            isNew ? tr("Akun Dibuat", "Account Created") : tr("Akun Diperbarui", "Account Updated"),
            `${acc.code} — ${acc.name}`
          );
        }}
      />
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ListOrdered,
  ShieldCheck,
} from "lucide-react";
import { SpendReceiveForm } from "./SpendReceiveForm";
import { TransferMoneyForm } from "./TransferMoneyForm";
import { BankRegister } from "./BankRegister";
import { ReconcileAccounts } from "./ReconcileAccounts";
import { useI18n } from "../../lib/i18n";
import type { Account, BankingSubTab, Card, TaxCode } from "../../types/accounting";

interface BankingModuleProps {
  accounts: Account[];
  cards: Card[];
  taxCodes: TaxCode[];
  currencyCode: string;
  initialTab?: BankingSubTab;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function BankingModule({
  accounts,
  cards,
  taxCodes,
  currencyCode,
  initialTab = "spend",
  onRefresh,
  onNotify,
}: BankingModuleProps) {
  const { t, tr } = useI18n();
  const [subTab, setSubTab] = useState<BankingSubTab>(initialTab);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const handleLedgerChanged = async (title: string, description: string) => {
    await onRefresh();
    setRefreshTick((t) => t + 1);
    onNotify("success", title, description);
  };

  const tabs: { id: BankingSubTab; label: string; icon: typeof ArrowUpRight; accent: string }[] = [
    { id: "spend", label: t("banking.tabSpend"), icon: ArrowUpRight, accent: "text-[#D97706]" },
    { id: "receive", label: t("banking.tabReceive"), icon: ArrowDownLeft, accent: "text-[#10B981]" },
    { id: "transfer", label: t("banking.tabTransfer"), icon: ArrowLeftRight, accent: "text-[#0F172A]" },
    { id: "register", label: t("banking.tabRegister"), icon: ListOrdered, accent: "text-[#0F172A]" },
    { id: "reconcile", label: t("banking.tabReconcile"), icon: ShieldCheck, accent: "text-[#10B981]" },
  ];

  const guidedSubtitle: Record<BankingSubTab, string> = {
    spend: tr(
      "Catat pengeluaran operasional langsung dari kas atau rekening bank Anda.",
      "Record direct operating disbursements from your cash or bank accounts."
    ),
    receive: tr(
      "Catat penerimaan kas langsung di luar faktur penjualan ke rekening tujuan.",
      "Record direct cash deposits outside of sales invoices into your bank."
    ),
    transfer: tr(
      "Pindahkan saldo antar rekening kas dan bank secara atomik tanpa selisih.",
      "Transfer funds atomically between your cash and bank accounts."
    ),
    register: tr(
      "Pantau riwayat mutasi kas/bank beserta saldo berjalan secara real-time.",
      "Inspect live cash & bank transaction history with running balances."
    ),
    reconcile: tr(
      "Cocokkan catatan kas di VeloLedger dengan mutasi rekening koran hingga selisih Rp 0,00.",
      "Match VeloLedger cash entries against your bank statement until out-of-balance is Rp 0,00."
    ),
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="bento-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("banking.title")}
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

      {subTab === "spend" && (
        <SpendReceiveForm
          mode="spend"
          accounts={accounts}
          cards={cards}
          taxCodes={taxCodes}
          currencyCode={currencyCode}
          onRecorded={(entry) =>
            handleLedgerChanged(
              tr("Kas Keluar Tercatat", "Spend Money Recorded"),
              tr(`${entry.journal_no} diposting dan saldo bank diperbarui.`, `${entry.journal_no} posted and bank balance updated.`)
            )
          }
          onNotify={onNotify}
        />
      )}

      {subTab === "receive" && (
        <SpendReceiveForm
          mode="receive"
          accounts={accounts}
          cards={cards}
          taxCodes={taxCodes}
          currencyCode={currencyCode}
          onRecorded={(entry) =>
            handleLedgerChanged(
              tr("Kas Masuk Tercatat", "Receive Money Recorded"),
              tr(`${entry.journal_no} diposting dan saldo bank diperbarui.`, `${entry.journal_no} posted and bank balance updated.`)
            )
          }
          onNotify={onNotify}
        />
      )}

      {subTab === "transfer" && (
        <TransferMoneyForm
          accounts={accounts}
          currencyCode={currencyCode}
          onRecorded={(entry) =>
            handleLedgerChanged(
              tr("Transfer Dana Selesai", "Transfer Completed"),
              tr(`${entry.journal_no} berhasil memindahkan dana antar akun.`, `${entry.journal_no} transferred funds between accounts.`)
            )
          }
          onNotify={onNotify}
        />
      )}

      {subTab === "register" && (
        <BankRegister
          accounts={accounts}
          currencyCode={currencyCode}
          refreshTrigger={refreshTick}
          onNotify={onNotify}
        />
      )}

      {subTab === "reconcile" && (
        <ReconcileAccounts
          accounts={accounts}
          currencyCode={currencyCode}
          refreshTrigger={refreshTick}
          onReconciled={async () => {
            await onRefresh();
            setRefreshTick((t) => t + 1);
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

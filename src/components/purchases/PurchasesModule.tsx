import { useEffect, useState } from "react";
import { FilePlus2, CreditCard, ListFilter } from "lucide-react";
import { EnterPurchasesForm } from "./EnterPurchasesForm";
import { PayBillsPanel } from "./PayBillsPanel";
import { PurchasesRegisterPanel } from "./PurchasesRegisterPanel";
import { DocumentPreviewModal } from "../common/DocumentPreviewModal";
import { useI18n } from "../../lib/i18n";
import type {
  Account,
  Card,
  Company,
  Currency,
  Item,
  Purchase,
  PurchaseDetail,
  PurchaseDocType,
  PurchasesSubTab,
  TaxCode,
} from "../../types/accounting";

interface PurchasesModuleProps {
  company: Company;
  accounts: Account[];
  cards: Card[];
  items: Item[];
  taxCodes: TaxCode[];
  currencies: Currency[];
  purchases: Purchase[];
  initialTab?: PurchasesSubTab;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function PurchasesModule({
  company,
  accounts,
  cards,
  items,
  taxCodes,
  currencies,
  purchases,
  initialTab = "enter",
  onRefresh,
  onNotify,
}: PurchasesModuleProps) {
  const { t, tr } = useI18n();
  const [subTab, setSubTab] = useState<PurchasesSubTab>(initialTab);
  const [prefillDocType, setPrefillDocType] = useState<PurchaseDocType>("Bill");
  const [prefillSupplierId, setPrefillSupplierId] = useState<number | null>(null);
  const [previewDetail, setPreviewDetail] = useState<PurchaseDetail | null>(null);
  const [previewView, setPreviewView] = useState<"document" | "journal">("document");

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const tabs: { id: PurchasesSubTab; label: string; icon: typeof FilePlus2 }[] = [
    { id: "enter", label: t("purchases.tabEnter"), icon: FilePlus2 },
    { id: "pay-bills", label: t("purchases.tabPay"), icon: CreditCard },
    { id: "register", label: t("purchases.tabRegister"), icon: ListFilter },
  ];

  const guidedSubtitle: Record<PurchasesSubTab, string> = {
    enter: tr(
      "Catat pesanan atau tagihan pemasok untuk menambah stok & memperbarui HPP rata-rata bergerak.",
      "Record purchase orders or supplier bills to receive stock & update moving average cost."
    ),
    "pay-bills": tr(
      "Alokasikan pembayaran ke pemasok untuk melunasi tagihan utang usaha yang masih terbuka.",
      "Allocate supplier payments against open payable bills from your bank accounts."
    ),
    register: tr(
      "Pantau seluruh dokumen pembelian, konversi PO ke Bill, atau tinjau jurnal utang usaha.",
      "Track all purchase documents, convert POs to Bills, or inspect AP journal postings."
    ),
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="bento-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("purchases.title")}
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
                <Icon className="w-3.5 h-3.5 text-[#D97706]" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "enter" && (
        <EnterPurchasesForm
          accounts={accounts}
          cards={cards}
          items={items}
          taxCodes={taxCodes}
          currencies={currencies}
          currencyCode={company.currency_code}
          initialDocType={prefillDocType}
          initialSupplierId={prefillSupplierId}
          onCreated={async (detail) => {
            await onRefresh();
            onNotify(
              "success",
              tr(`${detail.purchase.doc_type} Tercatat`, `${detail.purchase.doc_type} Recorded`),
              tr(
                `${detail.purchase.bill_no} tersimpan${detail.purchase.journal_entry_id ? " dan diposting ke Utang & Persediaan." : "."}`,
                `${detail.purchase.bill_no} saved${detail.purchase.journal_entry_id ? " and posted to AP & Inventory." : "."}`
              )
            );
          }}
          onNotify={onNotify}
        />
      )}

      {subTab === "pay-bills" && (
        <PayBillsPanel
          accounts={accounts}
          cards={cards}
          purchases={purchases}
          currencyCode={company.currency_code}
          initialSupplierId={prefillSupplierId}
          onRecorded={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === "register" && (
        <PurchasesRegisterPanel
          purchases={purchases}
          currencyCode={company.currency_code}
          onRefresh={onRefresh}
          onCreateNew={() => {
            setPrefillDocType("Bill");
            setSubTab("enter");
          }}
          onPreview={(detail, view) => {
            setPreviewDetail(detail);
            setPreviewView(view);
          }}
          onPayBillFor={(suppId) => {
            setPrefillSupplierId(suppId);
            setSubTab("pay-bills");
          }}
          onCreateReturnFor={(suppId) => {
            setPrefillSupplierId(suppId);
            setPrefillDocType("DebitNote");
            setSubTab("enter");
          }}
          onNotify={onNotify}
        />
      )}

      <DocumentPreviewModal
        company={company}
        saleDetail={null}
        purchaseDetail={previewDetail}
        initialView={previewView}
        onClose={() => setPreviewDetail(null)}
      />
    </div>
  );
}

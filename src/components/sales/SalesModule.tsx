import { useEffect, useState } from "react";
import { FilePlus2, Wallet, ListFilter } from "lucide-react";
import { EnterSalesForm } from "./EnterSalesForm";
import { ReceivePaymentsPanel } from "./ReceivePaymentsPanel";
import { SalesRegisterPanel } from "./SalesRegisterPanel";
import { DocumentPreviewModal } from "../common/DocumentPreviewModal";
import { useI18n } from "../../lib/i18n";
import type {
  Account,
  Card,
  Company,
  Currency,
  Item,
  Sale,
  SaleDetail,
  SaleDocType,
  SalesSubTab,
  TaxCode,
} from "../../types/accounting";

interface SalesModuleProps {
  company: Company;
  accounts: Account[];
  cards: Card[];
  items: Item[];
  taxCodes: TaxCode[];
  currencies: Currency[];
  sales: Sale[];
  initialTab?: SalesSubTab;
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

export function SalesModule({
  company,
  accounts,
  cards,
  items,
  taxCodes,
  currencies,
  sales,
  initialTab = "enter",
  onRefresh,
  onNotify,
}: SalesModuleProps) {
  const { t, tr } = useI18n();
  const [subTab, setSubTab] = useState<SalesSubTab>(initialTab);
  const [prefillDocType, setPrefillDocType] = useState<SaleDocType>("Invoice");
  const [prefillCustomerId, setPrefillCustomerId] = useState<number | null>(null);
  const [previewDetail, setPreviewDetail] = useState<SaleDetail | null>(null);
  const [previewView, setPreviewView] = useState<"document" | "journal">("document");

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const tabs: { id: SalesSubTab; label: string; icon: typeof FilePlus2 }[] = [
    { id: "enter", label: t("sales.tabEnter"), icon: FilePlus2 },
    { id: "receive-payments", label: t("sales.tabReceive"), icon: Wallet },
    { id: "register", label: t("sales.tabRegister"), icon: ListFilter },
  ];

  const guidedSubtitle: Record<SalesSubTab, string> = {
    enter: tr(
      "Buat Penawaran, Pesanan, Faktur Penjualan, atau Retur dengan HPP & PPN otomatis.",
      "Create Quotes, Orders, Tax Invoices, or Credit Notes with automated COGS & PPN."
    ),
    "receive-payments": tr(
      "Catat pelunasan sebagian atau penuh dari pelanggan atas faktur piutang yang masih terbuka.",
      "Record partial or full customer receipts against open sales invoices."
    ),
    register: tr(
      "Pantau seluruh dokumen penjualan, konversi Quote/Order ke Faktur, atau cetak bukti transaksi.",
      "Browse all sales documents, convert Quotes/Orders to Invoices, or preview & print."
    ),
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="bento-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">
            {t("sales.title")}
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
                <Icon className="w-3.5 h-3.5 text-[#10B981]" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "enter" && (
        <EnterSalesForm
          accounts={accounts}
          cards={cards}
          items={items}
          taxCodes={taxCodes}
          currencies={currencies}
          currencyCode={company.currency_code}
          initialDocType={prefillDocType}
          initialCustomerId={prefillCustomerId}
          onCreated={async (detail) => {
            await onRefresh();
            onNotify(
              "success",
              tr(`${detail.sale.doc_type} Tercatat`, `${detail.sale.doc_type} Recorded`),
              tr(
                `${detail.sale.invoice_no} tersimpan${detail.sale.journal_entry_id ? " dan diposting ke Buku Besar & Persediaan." : "."}`,
                `${detail.sale.invoice_no} saved${detail.sale.journal_entry_id ? " and posted to General Ledger & Inventory." : "."}`
              )
            );
          }}
          onNotify={onNotify}
        />
      )}

      {subTab === "receive-payments" && (
        <ReceivePaymentsPanel
          accounts={accounts}
          cards={cards}
          sales={sales}
          currencyCode={company.currency_code}
          initialCustomerId={prefillCustomerId}
          onRecorded={onRefresh}
          onNotify={onNotify}
        />
      )}

      {subTab === "register" && (
        <SalesRegisterPanel
          sales={sales}
          currencyCode={company.currency_code}
          onRefresh={onRefresh}
          onCreateNew={() => {
            setPrefillDocType("Invoice");
            setSubTab("enter");
          }}
          onPreview={(detail, view) => {
            setPreviewDetail(detail);
            setPreviewView(view);
          }}
          onReceivePaymentFor={(custId) => {
            setPrefillCustomerId(custId);
            setSubTab("receive-payments");
          }}
          onCreateReturnFor={(custId) => {
            setPrefillCustomerId(custId);
            setPrefillDocType("CreditNote");
            setSubTab("enter");
          }}
          onNotify={onNotify}
        />
      )}

      <DocumentPreviewModal
        company={company}
        saleDetail={previewDetail}
        purchaseDetail={null}
        initialView={previewView}
        onClose={() => setPreviewDetail(null)}
      />
    </div>
  );
}

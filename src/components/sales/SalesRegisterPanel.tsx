import { useMemo, useState } from "react";
import { Search, Eye, BookOpen, ArrowRightCircle, Wallet, RotateCcw, TrendingUp } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import { formatMoney } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import { EmptyState } from "../common/EmptyState";
import type { Sale, SaleDetail } from "../../types/accounting";

interface SalesRegisterPanelProps {
  sales: Sale[];
  currencyCode: string;
  onRefresh: () => Promise<void>;
  onCreateNew?: () => void;
  onPreview: (detail: SaleDetail, view: "document" | "journal") => void;
  onReceivePaymentFor: (customerId: number) => void;
  onCreateReturnFor: (customerId: number) => void;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

type RegTab = "all" | "quotes" | "orders" | "open" | "returns" | "closed";

export function SalesRegisterPanel({
  sales,
  currencyCode,
  onRefresh,
  onCreateNew,
  onPreview,
  onReceivePaymentFor,
  onCreateReturnFor,
  onNotify,
}: SalesRegisterPanelProps) {
  const { tr } = useI18n();
  const [tab, setTab] = useState<RegTab>("all");
  const [search, setSearch] = useState("");
  const [convertingId, setConvertingId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (tab === "quotes" && s.doc_type !== "Quote") return false;
      if (tab === "orders" && s.doc_type !== "Order") return false;
      if (tab === "open" && !(s.doc_type === "Invoice" && s.status === "Open")) return false;
      if (tab === "returns" && s.doc_type !== "CreditNote") return false;
      if (tab === "closed" && !(s.doc_type === "Invoice" && (s.status === "Paid" || s.status === "Closed")))
        return false;

      if (q) {
        return (
          s.invoice_no.toLowerCase().includes(q) ||
          s.card_name.toLowerCase().includes(q) ||
          s.memo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sales, tab, search]);

  const handleOpenDetail = async (id: number, view: "document" | "journal") => {
    try {
      const detail = await api.getSaleDetail(id);
      onPreview(detail, view);
    } catch (err) {
      onNotify("error", tr("Gagal Memuat Dokumen", "Failed to Load Document"), extractErrorMessage(err));
    }
  };

  const handleConvert = async (sale: Sale) => {
    setConvertingId(sale.id);
    try {
      const converted = await api.convertSaleToInvoice(sale.id, false);
      await onRefresh();
      onNotify(
        "success",
        tr("Dikonversi ke Faktur Penjualan", "Converted to Sales Invoice"),
        tr(
          `${sale.invoice_no} dikonversi menjadi ${converted.sale.invoice_no} dan diposting ke buku besar & stok.`,
          `${sale.invoice_no} converted to ${converted.sale.invoice_no} and posted to ledger & stock.`
        )
      );
    } catch (err) {
      onNotify("error", tr("Konversi Gagal", "Conversion Failed"), extractErrorMessage(err));
    } finally {
      setConvertingId(null);
    }
  };

  const statusLabel = (st: string) => {
    switch (st) {
      case "Paid": return tr("Lunas", "Paid");
      case "Closed": return tr("Selesai", "Closed");
      case "Open": return tr("Terbuka", "Open");
      case "Void": return tr("Dibatalkan", "Void");
      default: return st;
    }
  };

  const tabs: { id: RegTab; label: string }[] = [
    { id: "all", label: tr("Semua Penjualan", "All Sales") },
    { id: "quotes", label: tr("Penawaran", "Quotes") },
    { id: "orders", label: tr("Pesanan", "Orders") },
    { id: "open", label: tr("Faktur Terbuka", "Open Invoices") },
    { id: "returns", label: tr("Retur & Kredit", "Returns & Credits") },
    { id: "closed", label: tr("Faktur Lunas", "Closed Invoices") },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              tab === t.id
                ? "bg-[#0F172A] text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-card">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Cari no. faktur, pelanggan, atau memo...", "Search invoice no, customer, or memo...")}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm text-[#0F172A] focus:outline-none focus:border-[#10B981]"
          />
        </div>
      </div>

      {/* Mobile Stacked Bento Cards */}
      <div className="md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bento-card p-6">
            <EmptyState
              icon={TrendingUp}
              title={tr("Belum Ada Transaksi Penjualan", "No Sales Documents Found")}
              description={tr(
                "Buat faktur penjualan, penawaran, atau pesanan pelanggan pertama Anda.",
                "Create your first sales invoice, quote, or order."
              )}
              actionLabel={onCreateNew ? tr("+ Buat Faktur Pertama", "+ Create First Invoice") : undefined}
              onAction={onCreateNew}
            />
          </div>
        ) : (
          filtered.map((s) => {
            const balanceDue =
              s.doc_type === "Invoice" ? Math.max(0, s.total_amount - s.amount_paid) : 0;
            return (
              <div
                key={`m-${s.id}`}
                onClick={() => handleOpenDetail(s.id, "document")}
                className="bento-card p-3.5 cursor-pointer active:scale-[0.99] transition-transform"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-financial text-xs font-bold text-[#0F172A]">
                        {s.invoice_no}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {s.doc_type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          s.status === "Paid" || s.status === "Closed"
                            ? "bg-emerald-50 text-[#10B981]"
                            : s.status === "Void"
                              ? "bg-rose-50 text-[#E11D48]"
                              : "bg-amber-50 text-[#D97706]"
                        }`}
                      >
                        {statusLabel(s.status)}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#0F172A] mt-1 truncate">{s.card_name}</p>
                    <p className="text-[11px] font-financial text-slate-400 mt-0.5">{s.date}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-financial text-xs font-bold text-[#0F172A]">
                      {formatMoney(s.total_amount, currencyCode)}
                    </p>
                    {balanceDue > 0 && (
                      <p className="font-financial text-[10px] font-semibold text-[#D97706] mt-0.5">
                        {tr("Sisa", "Due")} {formatMoney(balanceDue, currencyCode)}
                      </p>
                    )}
                  </div>
                </div>
                {((s.doc_type === "Quote" || s.doc_type === "Order") ||
                  (s.doc_type === "Invoice" && s.status === "Open")) && (
                  <div
                    className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {(s.doc_type === "Quote" || s.doc_type === "Order") && (
                      <button
                        disabled={convertingId === s.id}
                        onClick={() => handleConvert(s)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#10B981] text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        <ArrowRightCircle className="w-3.5 h-3.5" />
                        {tr("Ubah ke Faktur", "Convert to Invoice")}
                      </button>
                    )}
                    {s.doc_type === "Invoice" && s.status === "Open" && (
                      <button
                        onClick={() => onReceivePaymentFor(s.card_id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-50 text-[#059669] border border-emerald-200 text-[11px] font-semibold"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        {tr("Terima Pembayaran", "Receive Payment")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-2 w-24">{tr("Tanggal", "Date")}</th>
                <th className="py-3 px-2 w-32">{tr("No. Dok", "Doc No")}</th>
                <th className="py-3 px-2 w-24">{tr("Tipe", "Type")}</th>
                <th className="py-3 px-2">{tr("Pelanggan", "Customer")}</th>
                <th className="py-3 px-2 text-right w-36">{tr("Total", "Total")}</th>
                <th className="py-3 px-2 text-right w-36">{tr("Sisa Tagihan", "Balance Due")}</th>
                <th className="py-3 px-2 w-20">{tr("Status", "Status")}</th>
                <th className="py-3 pl-2 pr-5 text-right w-44">{tr("Aksi", "Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={TrendingUp}
                      title={tr("Belum Ada Transaksi Penjualan", "No Sales Documents Found")}
                      description={tr(
                        "Buat faktur penjualan, penawaran, atau pesanan pelanggan pertama Anda untuk mulai melacak pendapatan & piutang.",
                        "Create your first sales invoice, quote, or order to start tracking revenue and receivables."
                      )}
                      actionLabel={onCreateNew ? tr("+ Buat Faktur Pertama", "+ Create First Invoice") : undefined}
                      onAction={onCreateNew}
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const balanceDue =
                    s.doc_type === "Invoice" ? Math.max(0, s.total_amount - s.amount_paid) : 0;
                  return (
                    <tr key={s.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 pl-5 pr-2 font-financial text-slate-600 whitespace-nowrap">
                        {s.date}
                      </td>
                      <td className="py-3 px-2 font-financial font-bold text-[#0F172A] whitespace-nowrap">
                        {s.invoice_no}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {s.doc_type}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <p className="font-semibold text-[#0F172A]">{s.card_name}</p>
                        {s.memo && <p className="text-[11px] text-slate-400 truncate max-w-xs">{s.memo}</p>}
                      </td>
                      <td className="py-3 px-2 text-right font-financial font-bold text-[#0F172A] whitespace-nowrap">
                        {formatMoney(s.total_amount, currencyCode)}
                      </td>
                      <td className="py-3 px-2 text-right font-financial font-bold whitespace-nowrap">
                        {balanceDue > 0 ? (
                          <span className="text-[#D97706]">{formatMoney(balanceDue, currencyCode)}</span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            s.status === "Paid" || s.status === "Closed"
                              ? "bg-emerald-50 text-[#10B981]"
                              : s.status === "Void"
                                ? "bg-rose-50 text-[#E11D48]"
                                : "bg-amber-50 text-[#D97706]"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(s.doc_type === "Quote" || s.doc_type === "Order") && (
                            <button
                              disabled={convertingId === s.id}
                              onClick={() => handleConvert(s)}
                              title="Convert to Sales Invoice"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#10B981] text-white text-[10px] font-semibold hover:bg-[#059669] disabled:opacity-50"
                            >
                              <ArrowRightCircle className="w-3 h-3" />
                              Invoice
                            </button>
                          )}
                          {s.doc_type === "Invoice" && s.status === "Open" && (
                            <button
                              onClick={() => onReceivePaymentFor(s.card_id)}
                              title="Record Payment"
                              className="p-1.5 rounded-md text-[#10B981] hover:bg-emerald-50"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {s.doc_type === "Invoice" && (
                            <button
                              onClick={() => onCreateReturnFor(s.card_id)}
                              title="Create Credit Note / Return"
                              className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenDetail(s.id, "document")}
                            title="Preview / Print Invoice"
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {s.journal_entry_id && (
                            <button
                              onClick={() => handleOpenDetail(s.id, "journal")}
                              title="View Posted Journal"
                              className="p-1.5 rounded-md text-slate-400 hover:text-[#D97706] hover:bg-amber-50"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

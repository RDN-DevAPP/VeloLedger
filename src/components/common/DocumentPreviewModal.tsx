import { useEffect, useState } from "react";
import { X, Printer, FileText, BookOpen, FileSpreadsheet } from "lucide-react";
import { api } from "../../lib/api";
import { formatBpsAsPercent, formatMoney, formatQty } from "../../lib/currency";
import { promptAndExportReport } from "../../lib/exportHelper";
import type {
  Company,
  ExportRow,
  JournalEntryDetail,
  PurchaseDetail,
  SaleDetail,
} from "../../types/accounting";

interface DocumentPreviewModalProps {
  company: Company;
  saleDetail: SaleDetail | null;
  purchaseDetail: PurchaseDetail | null;
  initialView?: "document" | "journal";
  onClose: () => void;
}

export function DocumentPreviewModal({
  company,
  saleDetail,
  purchaseDetail,
  initialView = "document",
  onClose,
}: DocumentPreviewModalProps) {
  const [view, setView] = useState<"document" | "journal">(initialView);
  const [journalDetail, setJournalDetail] = useState<JournalEntryDetail | null>(null);
  const [loadingJournal, setLoadingJournal] = useState(false);

  const journalEntryId =
    saleDetail?.sale.journal_entry_id ?? purchaseDetail?.purchase.journal_entry_id ?? null;

  useEffect(() => {
    setView(initialView);
    setJournalDetail(null);
    if (journalEntryId !== null) {
      setLoadingJournal(true);
      api
        .getJournalEntryDetail(journalEntryId)
        .then((d) => setJournalDetail(d))
        .catch(() => setJournalDetail(null))
        .finally(() => setLoadingJournal(false));
    }
  }, [saleDetail, purchaseDetail, initialView, journalEntryId]);

  if (!saleDetail && !purchaseDetail) return null;

  const isSale = Boolean(saleDetail);
  const docNo = isSale ? saleDetail!.sale.invoice_no : purchaseDetail!.purchase.bill_no;
  const docType = isSale ? saleDetail!.sale.doc_type : purchaseDetail!.purchase.doc_type;
  const layout = isSale ? saleDetail!.sale.layout : purchaseDetail!.purchase.layout;
  const date = isSale ? saleDetail!.sale.date : purchaseDetail!.purchase.date;
  const dueDate = isSale ? saleDetail!.sale.due_date : purchaseDetail!.purchase.due_date;
  const cardName = isSale ? saleDetail!.sale.card_name : purchaseDetail!.purchase.card_name;
  const cardCode = isSale ? saleDetail!.sale.card_code : purchaseDetail!.purchase.card_code;
  const memo = isSale ? saleDetail!.sale.memo : purchaseDetail!.purchase.memo;
  const subtotal = isSale ? saleDetail!.sale.subtotal : purchaseDetail!.purchase.subtotal;
  const taxTotal = isSale ? saleDetail!.sale.tax_total : purchaseDetail!.purchase.tax_total;
  const totalAmount = isSale ? saleDetail!.sale.total_amount : purchaseDetail!.purchase.total_amount;
  const amountPaid = isSale ? saleDetail!.sale.amount_paid : purchaseDetail!.purchase.amount_paid;
  const status = isSale ? saleDetail!.sale.status : purchaseDetail!.purchase.status;
  const docCurrencyCode = isSale
    ? saleDetail!.sale.currency_code
    : purchaseDetail!.purchase.currency_code;
  const exchangeRate = isSale
    ? saleDetail!.sale.exchange_rate_to_base
    : purchaseDetail!.purchase.exchange_rate_to_base;
  const foreignTotalAmount = isSale
    ? saleDetail!.sale.foreign_total_amount
    : purchaseDetail!.purchase.foreign_total_amount;
  const isForeignCurrency = docCurrencyCode && docCurrencyCode !== company.currency_code;
  const balanceDue = Math.max(0, totalAmount - amountPaid);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-elevated overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-6 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 border border-slate-200">
            <button
              onClick={() => setView("document")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold ${
                view === "document" ? "bg-white text-[#0F172A] shadow-sm" : "text-slate-600"
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-[#10B981]" />
              Document Preview
            </button>
            <button
              disabled={journalEntryId === null}
              onClick={() => setView("journal")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold disabled:opacity-40 ${
                view === "journal" ? "bg-white text-[#0F172A] shadow-sm" : "text-slate-600"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#D97706]" />
              Posted Journal
            </button>
          </div>

          <div className="flex items-center gap-2">
            {view === "document" && (
              <>
                <button
                  onClick={() => {
                    const lineRows: ExportRow[] = isSale
                      ? saleDetail!.lines.map((l): ExportRow => ({
                          cells: [
                            { text: l.item_code || l.account_code || "" },
                            { text: l.description || l.item_name || l.account_name || "" },
                            { number: l.quantity },
                            { money_minor: l.unit_price },
                            { text: l.discount_bps > 0 ? formatBpsAsPercent(l.discount_bps) : "0%" },
                            { text: l.tax_code || "NT" },
                            { money_minor: l.line_total },
                          ],
                        }))
                      : purchaseDetail!.lines.map((l): ExportRow => ({
                          cells: [
                            { text: l.item_code || l.account_code || "" },
                            { text: l.description || l.item_name || l.account_name || "" },
                            { number: l.quantity },
                            { money_minor: l.unit_cost },
                            { text: l.discount_bps > 0 ? formatBpsAsPercent(l.discount_bps) : "0%" },
                            { text: l.tax_code || "NT" },
                            { money_minor: l.line_total },
                          ],
                        }));
                    const exportRows: ExportRow[] = [
                      ...lineRows,
                      { cells: [{ text: "" }, { text: "Subtotal" }, { text: "" }, { text: "" }, { text: "" }, { text: "" }, { money_minor: subtotal }], is_bold: true },
                      { cells: [{ text: "" }, { text: "Tax (PPN)" }, { text: "" }, { text: "" }, { text: "" }, { text: "" }, { money_minor: taxTotal }], is_bold: true },
                      { cells: [{ text: "" }, { text: "Total Amount" }, { text: "" }, { text: "" }, { text: "" }, { text: "" }, { money_minor: totalAmount }], is_bold: true },
                    ];

                    promptAndExportReport({
                      company,
                      reportTitle: `${isSale ? "Sales" : "Purchase"} ${docType} ${docNo}`,
                      fileSlug: docNo,
                      periodLabel: `${isSale ? "Customer" : "Supplier"}: ${cardName} | Date: ${date}`,
                      format: "xlsx",
                      headers: ["Code", "Description", "Qty", "Unit Price", "Disc", "Tax", "Line Total"],
                      rows: exportRows,
                    }).catch(() => {});
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Excel
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
              </>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {view === "document" ? (
            <div className="space-y-6">
              {/* Printable Header */}
              <div className="flex items-start justify-between border-b border-slate-200 pb-5">
                <div className="flex items-start gap-3">
                  <img
                    src="/veloledger-logo.png"
                    alt="VeloLedger"
                    className="w-10 h-10 object-contain rounded-lg border border-slate-200 p-1"
                  />
                  <div>
                    <h3 className="text-base font-bold text-[#0F172A]">{company.name}</h3>
                    {company.address && (
                      <p className="text-xs text-slate-500 mt-0.5 max-w-sm">{company.address}</p>
                    )}
                    {company.npwp && (
                      <p className="text-xs font-financial text-slate-500 mt-0.5">
                        NPWP: {company.npwp}
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#10B981]">
                    {isSale ? "Sales" : "Purchase"} {docType}
                  </span>
                  <p className="font-financial text-lg font-bold text-[#0F172A] mt-0.5">{docNo}</p>
                  <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {status} · {layout} Layout
                  </span>
                </div>
              </div>

              {/* Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs bg-[#F8FAFC] border border-slate-200 rounded-xl p-4">
                <div className="col-span-2">
                  <span className="text-slate-400 block">{isSale ? "Bill To (Customer)" : "Vendor (Supplier)"}</span>
                  <span className="font-bold text-[#0F172A] text-sm block mt-0.5">{cardName}</span>
                  <span className="font-financial text-slate-500">{cardCode}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Date</span>
                  <span className="font-financial font-bold text-[#0F172A] mt-0.5 block">{date}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Due Date</span>
                  <span className="font-financial font-bold text-[#0F172A] mt-0.5 block">
                    {dueDate || "—"}
                  </span>
                </div>
              </div>

              {/* Lines Table */}
              <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full min-w-[560px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-2">{layout === "Item" ? "Item" : "Account"}</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2 text-right w-16">Qty</th>
                    <th className="py-2 px-2 text-right w-32">Unit Price</th>
                    <th className="py-2 px-2 text-right w-16">Disc</th>
                    <th className="py-2 px-2 w-14">Tax</th>
                    <th className="py-2 pl-2 text-right w-36">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isSale
                    ? saleDetail!.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-2 font-financial font-semibold text-[#0F172A]">
                            {l.item_code || l.account_code || "—"}
                          </td>
                          <td className="py-2.5 px-2 text-slate-700">
                            {l.description || l.item_name || l.account_name}
                          </td>
                          <td className="py-2.5 px-2 text-right font-financial">
                            {formatQty(l.quantity)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-financial">
                            {formatMoney(l.unit_price, company.currency_code)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-financial text-slate-500">
                            {l.discount_bps > 0 ? formatBpsAsPercent(l.discount_bps) : "—"}
                          </td>
                          <td className="py-2.5 px-2 font-financial text-[#D97706]">
                            {l.tax_code || "NT"}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-financial font-bold text-[#0F172A]">
                            {formatMoney(l.line_total, company.currency_code)}
                          </td>
                        </tr>
                      ))
                    : purchaseDetail!.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-2 font-financial font-semibold text-[#0F172A]">
                            {l.item_code || l.account_code || "—"}
                          </td>
                          <td className="py-2.5 px-2 text-slate-700">
                            {l.description || l.item_name || l.account_name}
                          </td>
                          <td className="py-2.5 px-2 text-right font-financial">
                            {formatQty(l.quantity)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-financial">
                            {formatMoney(l.unit_cost, company.currency_code)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-financial text-slate-500">
                            {l.discount_bps > 0 ? formatBpsAsPercent(l.discount_bps) : "—"}
                          </td>
                          <td className="py-2.5 px-2 font-financial text-[#D97706]">
                            {l.tax_code || "NT"}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-financial font-bold text-[#0F172A]">
                            {formatMoney(l.line_total, company.currency_code)}
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
              </div>

              {/* Totals Box */}
              <div className="flex flex-col sm:flex-row justify-between gap-4 pt-4 border-t border-slate-200">
                <div className="text-xs text-slate-500 max-w-sm">
                  {memo && (
                    <>
                      <span className="font-semibold text-slate-700 block mb-0.5">Memo / Notes</span>
                      <p>{memo}</p>
                    </>
                  )}
                </div>
                <div className="w-full sm:w-72 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subtotal (Excl. Tax)</span>
                    <span className="font-financial font-semibold text-[#0F172A]">
                      {formatMoney(subtotal, company.currency_code)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tax (PPN)</span>
                    <span className="font-financial font-semibold text-[#D97706]">
                      {formatMoney(taxTotal, company.currency_code)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                    <span className="font-bold text-[#0F172A]">
                      Total Amount ({company.currency_code})
                    </span>
                    <span className="font-financial font-bold text-[#0F172A]">
                      {formatMoney(totalAmount, company.currency_code)}
                    </span>
                  </div>
                  {isForeignCurrency && (
                    <div className="flex justify-between items-center rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-900">
                      <span>
                        Original ({docCurrencyCode} @ {(exchangeRate / 10000).toLocaleString("id-ID")})
                      </span>
                      <span className="font-financial font-bold">
                        {formatMoney(foreignTotalAmount, docCurrencyCode)}
                      </span>
                    </div>
                  )}
                  {(docType === "Invoice" || docType === "Bill") && (
                    <>
                      <div className="flex justify-between text-[#059669]">
                        <span>Amount Paid</span>
                        <span className="font-financial font-semibold">
                          {formatMoney(amountPaid, company.currency_code)}
                        </span>
                      </div>
                      <div className="flex justify-between font-bold text-[#0F172A]">
                        <span>Balance Due</span>
                        <span className="font-financial">
                          {formatMoney(balanceDue, company.currency_code)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : loadingJournal ? (
            <p className="py-10 text-center text-xs text-slate-400">Loading posted journal...</p>
          ) : !journalDetail ? (
            <p className="py-10 text-center text-xs text-slate-400">
              Quotes and Orders do not generate General Ledger postings until converted.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-financial text-sm font-bold text-[#0F172A]">
                    Journal {journalDetail.entry.journal_no}
                  </h4>
                  <p className="text-xs text-slate-500">{journalDetail.entry.memo}</p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-[#059669]">
                  {journalDetail.entry.status}
                </span>
              </div>

              <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full min-w-[460px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-500">
                    <th className="py-2.5 pl-3 pr-2">Account</th>
                    <th className="py-2.5 px-2">Line Memo</th>
                    <th className="py-2.5 px-2 text-right w-36">Debit</th>
                    <th className="py-2.5 pl-2 pr-3 text-right w-36">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {journalDetail.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pl-3 pr-2">
                        <span className="font-financial font-bold text-[#0F172A] mr-2">
                          {l.account_code}
                        </span>
                        <span className="text-slate-700">{l.account_name}</span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-500">{l.line_memo || "—"}</td>
                      <td className="py-2.5 px-2 text-right font-financial font-medium text-[#0F172A]">
                        {l.debit > 0 ? formatMoney(l.debit, company.currency_code) : "—"}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right font-financial font-medium text-[#0F172A]">
                        {l.credit > 0 ? formatMoney(l.credit, company.currency_code) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 font-financial font-bold text-[#0F172A]">
                    <td colSpan={2} className="py-2.5 pl-3 text-right pr-2 uppercase text-slate-500">
                      Totals
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {formatMoney(journalDetail.entry.total_debit, company.currency_code)}
                    </td>
                    <td className="py-2.5 pl-2 pr-3 text-right">
                      {formatMoney(journalDetail.entry.total_credit, company.currency_code)}
                    </td>
                  </tr>
                </tfoot>
              </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

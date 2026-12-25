import { useState } from "react";
import { TrendingUp, Percent, Activity, Users, Package } from "lucide-react";
import { formatBpsAsPercent, formatMoney, formatQty } from "../../lib/currency";
import { useI18n } from "../../lib/i18n";
import type { FinancialAnalytics } from "../../types/accounting";

interface AnalyticsDashboardProps {
  analytics: FinancialAnalytics | null;
  currencyCode: string;
  loading: boolean;
}

function formatRatioX(bps: number): string {
  const safe = Math.max(0, Math.trunc(bps));
  const whole = Math.floor(safe / 10000);
  const hundredths = Math.floor((safe % 10000) / 100);
  return `${whole}.${String(hundredths).padStart(2, "0")}x`;
}

export function AnalyticsDashboard({
  analytics,
  currencyCode,
  loading,
}: AnalyticsDashboardProps) {
  const { tr } = useI18n();
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [hoveredCashMonth, setHoveredCashMonth] = useState<number | null>(null);

  if (loading || !analytics) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center text-sm text-slate-400">
        {tr("Menghitung analitik keuangan...", "Computing financial analytics...")}
      </div>
    );
  }

  // Bar + Line Chart scale (Monthly Revenue vs Expense vs Net Profit)
  const maxBar = Math.max(
    1,
    ...analytics.monthly.map((m) => Math.max(m.revenue, m.expense, Math.abs(m.net_profit)))
  );

  // Cash Flow Area Chart scale
  const cashValues = analytics.monthly.map((m) => m.ending_cash);
  const minCash = Math.min(0, ...cashValues);
  const maxCash = Math.max(1, ...cashValues);
  const cashSpan = Math.max(1, maxCash - minCash);

  const chartW = 680;
  const chartH = 210;
  const padL = 16;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const cashPoints = analytics.monthly.map((m, idx) => {
    const x = padL + (idx / 11) * innerW;
    const y = padT + innerH - ((m.ending_cash - minCash) / cashSpan) * innerH;
    return { x, y, m };
  });

  const cashLinePath = cashPoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const cashAreaPath = `${cashLinePath} L ${(padL + innerW).toFixed(1)} ${(padT + innerH).toFixed(
    1
  )} L ${padL.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const maxCustSales = Math.max(1, ...analytics.top_customers.map((c) => c.total_sales));
  const maxItemRev = Math.max(1, ...analytics.top_items.map((i) => i.total_revenue));

  const hoveredBarPoint =
    hoveredMonth !== null ? analytics.monthly.find((m) => m.month === hoveredMonth) : null;
  const hoveredCashPoint =
    hoveredCashMonth !== null ? analytics.monthly.find((m) => m.month === hoveredCashMonth) : null;

  return (
    <div className="space-y-5">
      {/* Key Financial Ratios KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-card min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">{tr("Margin Laba Kotor", "Gross Profit Margin")}</span>
            <Percent className="w-4 h-4 text-[#10B981] shrink-0" />
          </div>
          <p className="font-financial text-2xl font-bold text-[#0F172A] mt-1.5">
            {formatBpsAsPercent(analytics.gross_margin_bps)}
          </p>
          <p className="text-[11px] font-financial text-slate-400 mt-1 truncate">
            {tr("Pend.", "Rev")}: {formatMoney(analytics.total_revenue_ytd, currencyCode)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-card min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">{tr("Margin Laba Bersih", "Net Profit Margin")}</span>
            <TrendingUp className="w-4 h-4 text-[#10B981] shrink-0" />
          </div>
          <p
            className={`font-financial text-2xl font-bold mt-1.5 ${
              analytics.net_profit_ytd >= 0 ? "text-[#10B981]" : "text-rose-600"
            }`}
          >
            {formatBpsAsPercent(analytics.net_margin_bps)}
          </p>
          <p className="text-[11px] font-financial text-slate-400 mt-1 truncate">
            {tr("Bersih", "Net")}: {formatMoney(analytics.net_profit_ytd, currencyCode)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-card min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">{tr("Rasio Lancar", "Current Ratio")}</span>
            <Activity className="w-4 h-4 text-[#D97706] shrink-0" />
          </div>
          <p className="font-financial text-2xl font-bold text-[#0F172A] mt-1.5">
            {analytics.current_ratio_bps > 0 ? formatRatioX(analytics.current_ratio_bps) : "—"}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{tr("Aset Lancar / Liabilitas Lancar", "Current Assets / Current Liabilities")}</p>
        </div>

        <div className="bg-[#0F172A] text-white rounded-xl p-4 shadow-card min-w-0">
          <span className="text-xs font-medium text-slate-400 block">{tr("Posisi Piutang / Utang", "AR / AP Position")}</span>
          <div className="mt-2 space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 truncate">{tr("Piutang (AR)", "Receivables (AR)")}</span>
              <span className="font-financial font-bold text-emerald-400 shrink-0">
                {formatMoney(analytics.total_ar, currencyCode)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 truncate">{tr("Utang (AP)", "Payables (AP)")}</span>
              <span className="font-financial font-bold text-amber-400 shrink-0">
                {formatMoney(analytics.total_ap, currencyCode)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Monthly Revenue vs Expense vs Net Profit */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-card min-w-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-[#0F172A]">
                {tr("Pendapatan vs Beban", "Revenue vs Expense")} (TB {analytics.fiscal_year})
              </h4>
              <p className="text-xs text-slate-500">{tr("Performa bulanan & tren laba bersih", "Monthly performance & net profit trend")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium shrink-0">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F172A]" /> {tr("Pendapatan", "Revenue")}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" /> {tr("Beban", "Expense")}
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> {tr("Bersih", "Net")}
              </span>
            </div>
          </div>

          <div className="h-6 text-xs font-financial text-slate-600 mb-1">
            {hoveredBarPoint ? (
              <div className="flex flex-wrap items-center gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-1">
                <span className="font-bold text-[#0F172A]">{hoveredBarPoint.label}:</span>
                <span>Rev {formatMoney(hoveredBarPoint.revenue, currencyCode)}</span>
                <span className="text-[#D97706]">
                  Exp {formatMoney(hoveredBarPoint.expense, currencyCode)}
                </span>
                <span className="text-[#10B981] font-bold">
                  Net {formatMoney(hoveredBarPoint.net_profit, currencyCode)}
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">Hover any month to inspect exact figures</span>
            )}
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-52">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + innerH * (1 - t);
              return (
                <line
                  key={t}
                  x1={padL}
                  x2={chartW - padR}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
              );
            })}

            {analytics.monthly.map((m, idx) => {
              const slotW = innerW / 12;
              const xCenter = padL + idx * slotW + slotW / 2;
              const barW = Math.min(14, slotW * 0.28);
              const revH = (m.revenue / maxBar) * innerH;
              const expH = (m.expense / maxBar) * innerH;

              return (
                <g
                  key={m.month}
                  onMouseEnter={() => setHoveredMonth(m.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={xCenter - slotW / 2}
                    y={padT}
                    width={slotW}
                    height={innerH}
                    fill={hoveredMonth === m.month ? "#F1F5F9" : "transparent"}
                    rx={4}
                  />
                  <rect
                    x={xCenter - barW - 1.5}
                    y={padT + innerH - revH}
                    width={barW}
                    height={Math.max(0, revH)}
                    fill="#0F172A"
                    rx={2.5}
                  />
                  <rect
                    x={xCenter + 1.5}
                    y={padT + innerH - expH}
                    width={barW}
                    height={Math.max(0, expH)}
                    fill="#D97706"
                    rx={2.5}
                  />
                  <text
                    x={xCenter}
                    y={chartH - 8}
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px] font-medium"
                  >
                    {m.label}
                  </text>
                </g>
              );
            })}

            {/* Net Profit overlay line */}
            <path
              d={analytics.monthly
                .map((m, idx) => {
                  const slotW = innerW / 12;
                  const x = padL + idx * slotW + slotW / 2;
                  const clamped = Math.max(0, m.net_profit);
                  const y = padT + innerH - (clamped / maxBar) * innerH;
                  return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(" ")}
              fill="none"
              stroke="#10B981"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Cash Flow Trend Area Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-bold text-[#0F172A]">
                Cash Balance Trend (FY {analytics.fiscal_year})
              </h4>
              <p className="text-xs text-slate-500">Cumulative ending Cash & Bank balance</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#059669]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Ending Cash
            </span>
          </div>

          <div className="h-6 text-xs font-financial text-slate-600 mb-1">
            {hoveredCashPoint ? (
              <div className="flex flex-wrap items-center gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-1">
                <span className="font-bold text-[#0F172A]">{hoveredCashPoint.label}:</span>
                <span className="text-[#10B981] font-bold">
                  Cash {formatMoney(hoveredCashPoint.ending_cash, currencyCode)}
                </span>
                <span className="text-slate-500">
                  In {formatMoney(hoveredCashPoint.cash_inflow, currencyCode)}
                </span>
                <span className="text-[#D97706]">
                  Out {formatMoney(hoveredCashPoint.cash_outflow, currencyCode)}
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">Hover points to inspect cash inflows & outflows</span>
            )}
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-52">
            <defs>
              <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + innerH * (1 - t);
              return (
                <line
                  key={t}
                  x1={padL}
                  x2={chartW - padR}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
              );
            })}
            <path d={cashAreaPath} fill="url(#cashGrad)" />
            <path
              d={cashLinePath}
              fill="none"
              stroke="#10B981"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {cashPoints.map(({ x, y, m }) => (
              <g
                key={m.month}
                onMouseEnter={() => setHoveredCashMonth(m.month)}
                onMouseLeave={() => setHoveredCashMonth(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={x}
                  cy={y}
                  r={hoveredCashMonth === m.month ? 5.5 : 3.5}
                  fill="#10B981"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={chartH - 8}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-medium"
                >
                  {m.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Top 5 Customers & Top 5 Best-Selling Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card">
          <h4 className="text-sm font-bold text-[#0F172A] flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-[#10B981]" />
            Top 5 Customers (FY {analytics.fiscal_year})
          </h4>
          {analytics.top_customers.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No invoiced customer sales yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.top_customers.map((c) => {
                const widthPct = Math.max(4, Math.round((c.total_sales / maxCustSales) * 100));
                return (
                  <div key={c.card_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0F172A] truncate">
                        <span className="font-financial text-slate-400 mr-1.5">{c.card_code}</span>
                        {c.name}
                      </span>
                      <span className="font-financial font-bold text-[#0F172A] shrink-0 ml-2">
                        {formatMoney(c.total_sales, currencyCode)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0F172A]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-card">
          <h4 className="text-sm font-bold text-[#0F172A] flex items-center gap-2 mb-4">
            <Package className="w-4 h-4 text-[#D97706]" />
            Top 5 Best-Selling Items (FY {analytics.fiscal_year})
          </h4>
          {analytics.top_items.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No item sales recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.top_items.map((item) => {
                const widthPct = Math.max(4, Math.round((item.total_revenue / maxItemRev) * 100));
                return (
                  <div key={item.item_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0F172A] truncate">
                        <span className="font-financial text-slate-400 mr-1.5">{item.item_code}</span>
                        {item.name}
                        <span className="text-[11px] font-financial text-slate-400 ml-1.5">
                          ({formatQty(item.qty_sold)} {item.unit})
                        </span>
                      </span>
                      <span className="font-financial font-bold text-[#059669] shrink-0 ml-2">
                        {formatMoney(item.total_revenue, currencyCode)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#10B981]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

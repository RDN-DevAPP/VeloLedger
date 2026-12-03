import { useMemo, useState } from "react";
import { Landmark, TrendingUp, ShoppingBag, Check } from "lucide-react";
import { api, extractErrorMessage } from "../../lib/api";
import type {
  Account,
  AccountClassification,
  LinkedAccount,
  LinkedAccountCategory,
} from "../../types/accounting";

interface LinkedAccountsPanelProps {
  accounts: Account[];
  linkedAccounts: LinkedAccount[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "success" | "error" | "warning", title: string, description?: string) => void;
}

interface LinkDefinition {
  category: LinkedAccountCategory;
  link_key: string;
  label: string;
  description: string;
  allowedClassifications: AccountClassification[];
}

const GROUPS: {
  category: LinkedAccountCategory;
  title: string;
  subtitle: string;
  icon: typeof Landmark;
  items: LinkDefinition[];
}[] = [
  {
    category: "Accounts",
    title: "Accounts & Banking",
    subtitle: "Core equity and cash clearing accounts used automatically during fiscal rollovers and deposits.",
    icon: Landmark,
    items: [
      {
        category: "Accounts",
        link_key: "retained_earnings",
        label: "Equity Account for Retained Earnings",
        description: "Accumulates net profits carried forward from prior fiscal years.",
        allowedClassifications: ["Equity"],
      },
      {
        category: "Accounts",
        link_key: "current_year_earnings",
        label: "Equity Account for Current Year Earnings",
        description: "Tracks live profit or loss for the active fiscal period.",
        allowedClassifications: ["Equity"],
      },
      {
        category: "Accounts",
        link_key: "historical_balancing",
        label: "Equity Account for Historical Balancing",
        description: "Captures any out-of-balance historical conversion adjustments.",
        allowedClassifications: ["Equity"],
      },
      {
        category: "Accounts",
        link_key: "undeposited_funds",
        label: "Bank Account for Undeposited Funds",
        description: "Holding account for customer cash/cheque receipts pending bank deposit.",
        allowedClassifications: ["Asset"],
      },
    ],
  },
  {
    category: "Sales",
    title: "Sales Linked Accounts",
    subtitle: "Default accounts automatically debited/credited on customer invoices and receipts.",
    icon: TrendingUp,
    items: [
      {
        category: "Sales",
        link_key: "trade_debtors",
        label: "Asset Account for Tracking Receivables (Trade Debtors)",
        description: "Control account for unpaid customer invoices (Piutang Usaha).",
        allowedClassifications: ["Asset"],
      },
      {
        category: "Sales",
        link_key: "bank_for_receipts",
        label: "Bank Account for Customer Receipts",
        description: "Default operating bank account receiving customer payments.",
        allowedClassifications: ["Asset"],
      },
      {
        category: "Sales",
        link_key: "sales_discounts",
        label: "Income/Expense Account for Early Payment Discounts",
        description: "Records discounts granted to customers on sales invoices.",
        allowedClassifications: ["Income", "Expense", "CostOfSales"],
      },
    ],
  },
  {
    category: "Purchases",
    title: "Purchases Linked Accounts",
    subtitle: "Default accounts automatically debited/credited on supplier bills and payments.",
    icon: ShoppingBag,
    items: [
      {
        category: "Purchases",
        link_key: "trade_creditors",
        label: "Liability Account for Tracking Payables (Trade Creditors)",
        description: "Control account for unpaid supplier bills (Utang Usaha).",
        allowedClassifications: ["Liability"],
      },
      {
        category: "Purchases",
        link_key: "bank_for_payments",
        label: "Bank Account for Paying Bills",
        description: "Default operating bank account used to pay supplier bills.",
        allowedClassifications: ["Asset", "Liability"],
      },
      {
        category: "Purchases",
        link_key: "freight_paid",
        label: "Expense / Cost Account for Freight Paid",
        description: "Tracks inbound shipping and delivery charges on purchases.",
        allowedClassifications: ["CostOfSales", "Expense"],
      },
    ],
  },
];

export function LinkedAccountsPanel({
  accounts,
  linkedAccounts,
  onRefresh,
  onNotify,
}: LinkedAccountsPanelProps) {
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const linkMap = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const l of linkedAccounts) {
      map.set(l.link_key, l.account_id);
    }
    return map;
  }, [linkedAccounts]);

  const activeDetails = useMemo(
    () => accounts.filter((a) => a.account_type === "Detail" && a.is_active),
    [accounts]
  );

  const handleSelectChange = async (def: LinkDefinition, rawVal: string) => {
    const nextAccountId = rawVal ? Number.parseInt(rawVal, 10) : null;
    setSavingKey(def.link_key);
    try {
      await api.upsertLinkedAccount({
        category: def.category,
        link_key: def.link_key,
        account_id: nextAccountId,
      });
      await onRefresh();
      onNotify("success", "Linked Account Saved", def.label);
    } catch (err) {
      onNotify("error", "Failed to Update Linked Account", extractErrorMessage(err));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {GROUPS.map((group) => {
        const Icon = group.icon;
        return (
          <div
            key={group.category}
            className="bg-white border border-slate-200 rounded-2xl shadow-card overflow-hidden"
          >
            <div className="px-6 py-4 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-[#10B981]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">{group.title}</h3>
                <p className="text-xs text-slate-500">{group.subtitle}</p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {group.items.map((def) => {
                const currentId = linkMap.get(def.link_key) ?? null;
                const filteredOptions = activeDetails.filter((a) =>
                  def.allowedClassifications.includes(a.classification)
                );
                const isSaving = savingKey === def.link_key;

                return (
                  <div
                    key={def.link_key}
                    className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#F8FAFC]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#0F172A]">{def.label}</p>
                        {currentId !== null && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#059669] bg-emerald-50 px-1.5 py-0.5 rounded">
                            <Check className="w-2.5 h-2.5" />
                            Linked
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{def.description}</p>
                    </div>

                    <div className="w-full lg:w-80 shrink-0">
                      <select
                        disabled={isSaving}
                        value={currentId ?? ""}
                        onChange={(e) => handleSelectChange(def, e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-financial text-[#0F172A] bg-white hover:border-slate-300 focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/15 disabled:opacity-60"
                      >
                        <option value="">— Unassigned —</option>
                        {filteredOptions.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

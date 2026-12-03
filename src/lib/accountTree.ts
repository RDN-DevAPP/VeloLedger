import type { Account, AccountClassification, OpeningBalanceSummary } from "../types/accounting";

export interface AccountTreeNode {
  account: Account;
  depth: number;
  hasChildren: boolean;
  /** For Header accounts: exact integer rollup of all Detail descendants. For Detail: its own current_balance. */
  rollupCurrentBalance: number;
  /** For Header accounts: exact integer rollup of opening balances of all Detail descendants. */
  rollupOpeningBalance: number;
}

/**
 * Builds a flat, hierarchy-ordered list of AccountTreeNodes with exact integer Header rollups.
 */
export function buildAccountTree(accounts: Account[]): AccountTreeNode[] {
  const byId = new Map<number, Account>();
  const childrenMap = new Map<number | null, Account[]>();

  for (const acc of accounts) {
    byId.set(acc.id, acc);
    const parentKey = acc.parent_id !== null && accounts.some((a) => a.id === acc.parent_id) ? acc.parent_id : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(acc);
    childrenMap.set(parentKey, list);
  }

  for (const list of childrenMap.values()) {
    list.sort((a, b) => a.code.localeCompare(b.code));
  }

  const rollupCurrentMap = new Map<number, number>();
  const rollupOpeningMap = new Map<number, number>();

  function computeRollup(acc: Account): { current: number; opening: number } {
    if (acc.account_type === "Detail") {
      rollupCurrentMap.set(acc.id, acc.current_balance);
      rollupOpeningMap.set(acc.id, acc.opening_balance);
      return { current: acc.current_balance, opening: acc.opening_balance };
    }
    const kids = childrenMap.get(acc.id) ?? [];
    let sumCurrent = 0;
    let sumOpening = 0;
    for (const child of kids) {
      const sub = computeRollup(child);
      sumCurrent += sub.current;
      sumOpening += sub.opening;
    }
    rollupCurrentMap.set(acc.id, sumCurrent);
    rollupOpeningMap.set(acc.id, sumOpening);
    return { current: sumCurrent, opening: sumOpening };
  }

  const roots = childrenMap.get(null) ?? [];
  for (const root of roots) {
    computeRollup(root);
  }

  const result: AccountTreeNode[] = [];
  function visit(acc: Account, depth: number) {
    const kids = childrenMap.get(acc.id) ?? [];
    result.push({
      account: acc,
      depth,
      hasChildren: kids.length > 0,
      rollupCurrentBalance: rollupCurrentMap.get(acc.id) ?? acc.current_balance,
      rollupOpeningBalance: rollupOpeningMap.get(acc.id) ?? acc.opening_balance,
    });
    for (const child of kids) {
      visit(child, depth + 1);
    }
  }

  for (const root of roots) {
    visit(root, 0);
  }

  return result;
}

export function computeLiveOpeningSummary(
  accounts: Account[],
  draftBalances: Record<number, number>
): OpeningBalanceSummary {
  let total_assets = 0;
  let total_liabilities = 0;
  let total_equity = 0;
  let total_income = 0;
  let total_expenses = 0;

  for (const acc of accounts) {
    if (acc.account_type !== "Detail") continue;
    const val = draftBalances[acc.id] ?? acc.opening_balance;
    switch (acc.classification) {
      case "Asset":
        total_assets += val;
        break;
      case "Liability":
        total_liabilities += val;
        break;
      case "Equity":
        total_equity += val;
        break;
      case "Income":
      case "OtherIncome":
        total_income += val;
        break;
      case "CostOfSales":
      case "Expense":
      case "OtherExpense":
        total_expenses += val;
        break;
    }
  }

  const total_pnl_net = total_income - total_expenses;
  const amount_left_to_allocate = total_assets - (total_liabilities + total_equity + total_pnl_net);

  return {
    total_assets,
    total_liabilities,
    total_equity,
    total_pnl_net,
    amount_left_to_allocate,
    is_balanced: amount_left_to_allocate === 0,
  };
}

export function sumClassificationCurrentBalance(
  accounts: Account[],
  classifications: AccountClassification[]
): number {
  let total = 0;
  for (const acc of accounts) {
    if (acc.account_type === "Detail" && classifications.includes(acc.classification)) {
      total += acc.current_balance;
    }
  }
  return total;
}

use crate::accounting::engine::normal_balance_delta;
use crate::error::{AppError, AppResult};
use crate::models::{
    AgingCardRow, AgingReport, AuditCheck, BalanceSheetReport, CashFlowLine, CashFlowReport,
    CompanyAuditReport, FinancialAnalytics, FinancialStatementLine, FindTransactionsQuery,
    FoundTransactionRow, GeneralLedgerAccountSection, GeneralLedgerLine, GeneralLedgerReport,
    InventoryValuationReport, InventoryValuationRow, LowStockAlertItem, MonthlyTrendPoint,
    OverdueDocumentItem, ProfitAndLossReport, ToDoListSummary, TopCustomerStat, TopItemStat,
    TrialBalanceReport, TrialBalanceRow,
};
use chrono::{Datelike, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::{BTreeMap, HashMap, HashSet};

fn is_debit_normal(classification: &str) -> bool {
    matches!(
        classification,
        "Asset" | "CostOfSales" | "Expense" | "OtherExpense"
    )
}

/// Computes integer ratio in basis points `round(numerator * 10_000 / denominator)` using `i128` (zero floats).
fn ratio_bps(numerator: i64, denominator: i64) -> i64 {
    if denominator == 0 {
        return 0;
    }
    let num = (numerator as i128) * 10_000_i128;
    let den = denominator as i128;
    let rounded = if (num >= 0 && den > 0) || (num <= 0 && den < 0) {
        (num + den / 2) / den
    } else {
        (num - den / 2) / den
    };
    i64::try_from(rounded).unwrap_or(0)
}

fn parse_naive_date(date_str: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(date_str.trim(), "%Y-%m-%d").ok()
}

fn resolve_fiscal_year_start(conn: &Connection, as_of_date: &str) -> String {
    let last_month: i32 = conn
        .query_row(
            "SELECT last_month_of_fiscal_year FROM companies ORDER BY id ASC LIMIT 1",
            [],
            |r| r.get(0),
        )
        .optional()
        .ok()
        .flatten()
        .unwrap_or(12);

    let as_of = parse_naive_date(as_of_date).unwrap_or_else(|| Utc::now().date_naive());
    let start_month = if last_month >= 12 { 1 } else { (last_month + 1) as u32 };
    let year = if (as_of.month() as i32) > last_month || last_month >= 12 {
        as_of.year()
    } else {
        as_of.year() - 1
    };

    format!("{:04}-{:02}-01", year, start_month)
}

#[derive(Debug, Clone)]
struct DetailAccountRow {
    id: i64,
    code: String,
    name: String,
    classification: String,
    sub_type: String,
    opening_balance: i64,
    current_balance: i64,
}

fn load_detail_accounts(conn: &Connection) -> AppResult<Vec<DetailAccountRow>> {
    let mut stmt = conn.prepare(
        "SELECT id, code, name, classification, sub_type, opening_balance, current_balance
         FROM accounts
         WHERE account_type = 'Detail' AND is_active = 1
         ORDER BY code ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(DetailAccountRow {
            id: r.get(0)?,
            code: r.get(1)?,
            name: r.get(2)?,
            classification: r.get(3)?,
            sub_type: r.get(4)?,
            opening_balance: r.get(5)?,
            current_balance: r.get(6)?,
        })
    })?;
    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

/// Sums posted (debit, credit) per account_id matching optional inclusive start_date and inclusive/exclusive end_date.
fn sum_posted_by_account(
    conn: &Connection,
    start_date: Option<&str>,
    end_date: Option<&str>,
    end_exclusive: bool,
) -> AppResult<HashMap<i64, (i64, i64)>> {
    let start = start_date.unwrap_or("");
    let end = end_date.unwrap_or("");
    let sql = if end_exclusive {
        "SELECT jl.account_id, COALESCE(SUM(jl.debit), 0), COALESCE(SUM(jl.credit), 0)
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         WHERE je.status = 'Posted'
           AND (?1 = '' OR je.date >= ?1)
           AND (?2 = '' OR je.date < ?2)
         GROUP BY jl.account_id"
    } else {
        "SELECT jl.account_id, COALESCE(SUM(jl.debit), 0), COALESCE(SUM(jl.credit), 0)
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         WHERE je.status = 'Posted'
           AND (?1 = '' OR je.date >= ?1)
           AND (?2 = '' OR je.date <= ?2)
         GROUP BY jl.account_id"
    };

    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![start, end], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?))
    })?;

    let mut map = HashMap::new();
    for r in rows {
        let (acc_id, d, c) = r?;
        map.insert(acc_id, (d, c));
    }
    Ok(map)
}

// ============================================================================
// 1. TRIAL BALANCE (NERACA SALDO)
// ============================================================================

pub fn generate_trial_balance(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
) -> AppResult<TrialBalanceReport> {
    let accounts = load_detail_accounts(conn)?;
    let prior_map = if start_date.trim().is_empty() {
        HashMap::new()
    } else {
        sum_posted_by_account(conn, None, Some(start_date.trim()), true)?
    };
    let period_map = sum_posted_by_account(
        conn,
        if start_date.trim().is_empty() { None } else { Some(start_date.trim()) },
        if end_date.trim().is_empty() { None } else { Some(end_date.trim()) },
        false,
    )?;

    let mut rows = Vec::new();
    let mut total_opening_debit: i64 = 0;
    let mut total_opening_credit: i64 = 0;
    let mut total_period_debit: i64 = 0;
    let mut total_period_credit: i64 = 0;
    let mut total_ending_debit: i64 = 0;
    let mut total_ending_credit: i64 = 0;

    for acc in accounts {
        let (prior_d, prior_c) = prior_map.get(&acc.id).copied().unwrap_or((0, 0));
        let prior_delta = normal_balance_delta(&acc.classification, prior_d, prior_c)?;
        let opening_signed = acc.opening_balance.saturating_add(prior_delta);

        let (period_debit, period_credit) = period_map.get(&acc.id).copied().unwrap_or((0, 0));
        let period_delta = normal_balance_delta(&acc.classification, period_debit, period_credit)?;
        let ending_signed = opening_signed.saturating_add(period_delta);

        let (opening_debit, opening_credit) = if is_debit_normal(&acc.classification) {
            if opening_signed >= 0 {
                (opening_signed, 0)
            } else {
                (0, -opening_signed)
            }
        } else if opening_signed >= 0 {
            (0, opening_signed)
        } else {
            (-opening_signed, 0)
        };

        let (ending_debit, ending_credit) = if is_debit_normal(&acc.classification) {
            if ending_signed >= 0 {
                (ending_signed, 0)
            } else {
                (0, -ending_signed)
            }
        } else if ending_signed >= 0 {
            (0, ending_signed)
        } else {
            (-ending_signed, 0)
        };

        if opening_debit == 0
            && opening_credit == 0
            && period_debit == 0
            && period_credit == 0
            && ending_debit == 0
            && ending_credit == 0
        {
            continue;
        }

        total_opening_debit = total_opening_debit.saturating_add(opening_debit);
        total_opening_credit = total_opening_credit.saturating_add(opening_credit);
        total_period_debit = total_period_debit.saturating_add(period_debit);
        total_period_credit = total_period_credit.saturating_add(period_credit);
        total_ending_debit = total_ending_debit.saturating_add(ending_debit);
        total_ending_credit = total_ending_credit.saturating_add(ending_credit);

        rows.push(TrialBalanceRow {
            account_id: acc.id,
            code: acc.code,
            name: acc.name,
            classification: acc.classification,
            opening_debit,
            opening_credit,
            period_debit,
            period_credit,
            ending_debit,
            ending_credit,
        });
    }

    Ok(TrialBalanceReport {
        start_date: start_date.trim().to_string(),
        end_date: end_date.trim().to_string(),
        rows,
        total_opening_debit,
        total_opening_credit,
        total_period_debit,
        total_period_credit,
        total_ending_debit,
        total_ending_credit,
        is_balanced: total_ending_debit == total_ending_credit,
    })
}

// ============================================================================
// 2. PROFIT & LOSS / INCOME STATEMENT (LAPORAN LABA RUGI)
// ============================================================================

pub fn generate_profit_and_loss(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
) -> AppResult<ProfitAndLossReport> {
    let accounts = load_detail_accounts(conn)?;
    let period_map = sum_posted_by_account(
        conn,
        if start_date.trim().is_empty() { None } else { Some(start_date.trim()) },
        if end_date.trim().is_empty() { None } else { Some(end_date.trim()) },
        false,
    )?;

    let fiscal_start = resolve_fiscal_year_start(
        conn,
        if end_date.trim().is_empty() { start_date } else { end_date },
    );
    let include_opening = start_date.trim().is_empty() || start_date.trim() <= fiscal_start.as_str();

    let mut income_lines = Vec::new();
    let mut cogs_lines = Vec::new();
    let mut expense_lines = Vec::new();
    let mut other_income_lines = Vec::new();
    let mut other_expense_lines = Vec::new();

    let mut total_income: i64 = 0;
    let mut total_cogs: i64 = 0;
    let mut total_expense: i64 = 0;
    let mut total_other_income: i64 = 0;
    let mut total_other_expense: i64 = 0;

    for acc in accounts {
        let is_pnl = matches!(
            acc.classification.as_str(),
            "Income" | "CostOfSales" | "Expense" | "OtherIncome" | "OtherExpense"
        );
        if !is_pnl {
            continue;
        }
        let (d, c) = period_map.get(&acc.id).copied().unwrap_or((0, 0));
        let mut amount = normal_balance_delta(&acc.classification, d, c)?;
        if include_opening && acc.opening_balance != 0 {
            amount = amount.saturating_add(acc.opening_balance);
        }
        if amount == 0 {
            continue;
        }

        let line = FinancialStatementLine {
            account_id: acc.id,
            code: acc.code,
            name: acc.name,
            classification: acc.classification.clone(),
            sub_type: acc.sub_type,
            amount,
            pct_of_revenue_bps: 0,
        };

        match acc.classification.as_str() {
            "Income" => {
                total_income = total_income.saturating_add(amount);
                income_lines.push(line);
            }
            "CostOfSales" => {
                total_cogs = total_cogs.saturating_add(amount);
                cogs_lines.push(line);
            }
            "Expense" => {
                total_expense = total_expense.saturating_add(amount);
                expense_lines.push(line);
            }
            "OtherIncome" => {
                total_other_income = total_other_income.saturating_add(amount);
                other_income_lines.push(line);
            }
            "OtherExpense" => {
                total_other_expense = total_other_expense.saturating_add(amount);
                other_expense_lines.push(line);
            }
            _ => {}
        }
    }

    // Populate % of Sales (basis points) cleanly using i128
    let base_rev = total_income;
    for list in [
        &mut income_lines,
        &mut cogs_lines,
        &mut expense_lines,
        &mut other_income_lines,
        &mut other_expense_lines,
    ] {
        for line in list.iter_mut() {
            line.pct_of_revenue_bps = ratio_bps(line.amount, base_rev);
        }
    }

    let gross_profit = total_income.saturating_sub(total_cogs);
    let operating_profit = gross_profit.saturating_sub(total_expense);
    let net_profit = operating_profit
        .saturating_add(total_other_income)
        .saturating_sub(total_other_expense);

    Ok(ProfitAndLossReport {
        start_date: start_date.trim().to_string(),
        end_date: end_date.trim().to_string(),
        income_lines,
        total_income,
        cogs_lines,
        total_cogs,
        gross_profit,
        gross_margin_bps: ratio_bps(gross_profit, base_rev),
        expense_lines,
        total_expense,
        operating_profit,
        operating_margin_bps: ratio_bps(operating_profit, base_rev),
        other_income_lines,
        total_other_income,
        other_expense_lines,
        total_other_expense,
        net_profit,
        net_margin_bps: ratio_bps(net_profit, base_rev),
    })
}

// ============================================================================
// 3. BALANCE SHEET (NERACA) WITH DYNAMIC CURRENT YEAR EARNINGS
// ============================================================================

pub fn generate_balance_sheet(conn: &Connection, as_of_date: &str) -> AppResult<BalanceSheetReport> {
    let accounts = load_detail_accounts(conn)?;
    let fiscal_start = resolve_fiscal_year_start(conn, as_of_date);

    let cumulative_map = sum_posted_by_account(
        conn,
        None,
        if as_of_date.trim().is_empty() { None } else { Some(as_of_date.trim()) },
        false,
    )?;

    // Current Year Earnings dynamically calculated from fiscal_year_start..=as_of_date
    let ytd_pnl = generate_profit_and_loss(conn, &fiscal_start, as_of_date)?;
    let current_year_earnings = ytd_pnl.net_profit;

    // Any prior-year P&L (posted strictly before fiscal_year_start) rolls into Retained Earnings
    let prior_pnl_map = sum_posted_by_account(conn, None, Some(&fiscal_start), true)?;
    let mut prior_years_earnings: i64 = 0;
    for acc in &accounts {
        let (d, c) = prior_pnl_map.get(&acc.id).copied().unwrap_or((0, 0));
        let delta = normal_balance_delta(&acc.classification, d, c)?;
        match acc.classification.as_str() {
            "Income" | "OtherIncome" => {
                prior_years_earnings = prior_years_earnings.saturating_add(delta)
            }
            "CostOfSales" | "Expense" | "OtherExpense" => {
                prior_years_earnings = prior_years_earnings.saturating_sub(delta)
            }
            _ => {}
        }
    }

    let cye_account_id: Option<i64> = conn
        .query_row(
            "SELECT account_id FROM linked_accounts WHERE link_key = 'current_year_earnings'",
            [],
            |r| r.get(0),
        )
        .optional()?
        .flatten();

    let re_account_id: Option<i64> = conn
        .query_row(
            "SELECT account_id FROM linked_accounts WHERE link_key = 'retained_earnings'",
            [],
            |r| r.get(0),
        )
        .optional()?
        .flatten();

    let mut asset_lines = Vec::new();
    let mut liability_lines = Vec::new();
    let mut equity_lines = Vec::new();

    let mut total_assets: i64 = 0;
    let mut total_liabilities: i64 = 0;
    let mut total_equity: i64 = 0;
    let mut injected_cye = false;

    for acc in accounts {
        let is_bs = matches!(acc.classification.as_str(), "Asset" | "Liability" | "Equity");
        if !is_bs {
            continue;
        }
        let (d, c) = cumulative_map.get(&acc.id).copied().unwrap_or((0, 0));
        let delta = normal_balance_delta(&acc.classification, d, c)?;
        let mut amount = acc.opening_balance.saturating_add(delta);

        if Some(acc.id) == cye_account_id {
            amount = amount.saturating_add(current_year_earnings);
            injected_cye = true;
        }
        if Some(acc.id) == re_account_id {
            amount = amount.saturating_add(prior_years_earnings);
        }

        if amount == 0 && Some(acc.id) != cye_account_id {
            continue;
        }

        let line = FinancialStatementLine {
            account_id: acc.id,
            code: acc.code,
            name: acc.name,
            classification: acc.classification.clone(),
            sub_type: acc.sub_type,
            amount,
            pct_of_revenue_bps: 0,
        };

        match acc.classification.as_str() {
            "Asset" => {
                total_assets = total_assets.saturating_add(amount);
                asset_lines.push(line);
            }
            "Liability" => {
                total_liabilities = total_liabilities.saturating_add(amount);
                liability_lines.push(line);
            }
            "Equity" => {
                total_equity = total_equity.saturating_add(amount);
                equity_lines.push(line);
            }
            _ => {}
        }
    }

    if !injected_cye && current_year_earnings != 0 {
        total_equity = total_equity.saturating_add(current_year_earnings);
        equity_lines.push(FinancialStatementLine {
            account_id: 0,
            code: "3-9000".to_string(),
            name: "Laba Tahun Berjalan (Current Year Earnings)".to_string(),
            classification: "Equity".to_string(),
            sub_type: "Equity".to_string(),
            amount: current_year_earnings,
            pct_of_revenue_bps: 0,
        });
    }

    let total_liabilities_and_equity = total_liabilities.saturating_add(total_equity);

    Ok(BalanceSheetReport {
        as_of_date: as_of_date.trim().to_string(),
        fiscal_year_start: fiscal_start,
        asset_lines,
        total_assets,
        liability_lines,
        total_liabilities,
        equity_lines,
        current_year_earnings,
        total_equity,
        total_liabilities_and_equity,
        is_balanced: total_assets == total_liabilities_and_equity,
    })
}

// ============================================================================
// 4. STATEMENT OF CASH FLOWS (DIRECT / CATEGORIZED METHOD)
// ============================================================================

pub fn generate_cash_flow(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
) -> AppResult<CashFlowReport> {
    let accounts = load_detail_accounts(conn)?;
    let bank_ids: HashSet<i64> = accounts
        .iter()
        .filter(|a| a.sub_type == "Bank")
        .map(|a| a.id)
        .collect();

    let prior_map = if start_date.trim().is_empty() {
        HashMap::new()
    } else {
        sum_posted_by_account(conn, None, Some(start_date.trim()), true)?
    };

    let mut opening_cash_balance: i64 = 0;
    for acc in &accounts {
        if bank_ids.contains(&acc.id) {
            let (pd, pc) = prior_map.get(&acc.id).copied().unwrap_or((0, 0));
            opening_cash_balance = opening_cash_balance
                .saturating_add(acc.opening_balance)
                .saturating_add(pd.saturating_sub(pc));
        }
    }

    // Load all posted journal entries in date range that touch at least one Bank account
    let mut entry_stmt = conn.prepare(
        "SELECT DISTINCT je.id
         FROM journal_entries je
         JOIN journal_lines jl ON jl.journal_entry_id = je.id
         JOIN accounts a ON a.id = jl.account_id
         WHERE je.status = 'Posted'
           AND a.sub_type = 'Bank'
           AND (?1 = '' OR je.date >= ?1)
           AND (?2 = '' OR je.date <= ?2)
         ORDER BY je.date ASC, je.id ASC",
    )?;
    let entry_ids: Vec<i64> = entry_stmt
        .query_map(params![start_date.trim(), end_date.trim()], |r| r.get(0))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut operating_agg: BTreeMap<(String, String), i64> = BTreeMap::new();
    let mut investing_agg: BTreeMap<(String, String), i64> = BTreeMap::new();
    let mut financing_agg: BTreeMap<(String, String), i64> = BTreeMap::new();

    for entry_id in entry_ids {
        let mut line_stmt = conn.prepare(
            "SELECT jl.account_id, a.code, a.name, a.classification, a.sub_type, jl.debit, jl.credit
             FROM journal_lines jl
             JOIN accounts a ON a.id = jl.account_id
             WHERE jl.journal_entry_id = ?1",
        )?;
        let lines: Vec<(i64, String, String, String, String, i64, i64)> = line_stmt
            .query_map(params![entry_id], |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut net_cash_delta: i64 = 0;
        let mut non_bank_lines = Vec::new();
        for row in lines {
            if bank_ids.contains(&row.0) {
                net_cash_delta = net_cash_delta.saturating_add(row.5.saturating_sub(row.6));
            } else {
                non_bank_lines.push(row);
            }
        }

        // Skip internal Bank-to-Bank transfers (net cash change across all banks == 0)
        if net_cash_delta == 0 {
            continue;
        }

        // Attribute each non-bank line's exact cash impact (credit on counter-account = cash inflow, debit = cash outflow)
        let mut attributed_sum: i64 = 0;
        for (_, code, name, classification, sub_type, debit, credit) in &non_bank_lines {
            let cash_effect = credit.saturating_sub(*debit);
            if cash_effect == 0 {
                continue;
            }
            attributed_sum = attributed_sum.saturating_add(cash_effect);
            let key = (code.clone(), name.clone());

            if sub_type == "FixedAsset" || sub_type == "OtherAsset" {
                *investing_agg.entry(key).or_insert(0) += cash_effect;
            } else if classification == "Equity" || sub_type == "LongTermLiability" {
                *financing_agg.entry(key).or_insert(0) += cash_effect;
            } else {
                *operating_agg.entry(key).or_insert(0) += cash_effect;
            }
        }

        let remainder = net_cash_delta.saturating_sub(attributed_sum);
        if remainder != 0 {
            *operating_agg
                .entry(("MISC".to_string(), "Other Operating Cash Movements".to_string()))
                .or_insert(0) += remainder;
        }
    }

    let to_lines = |agg: BTreeMap<(String, String), i64>| -> (Vec<CashFlowLine>, i64) {
        let mut lines = Vec::new();
        let mut total: i64 = 0;
        for ((code, name), amount) in agg {
            if amount == 0 {
                continue;
            }
            total = total.saturating_add(amount);
            lines.push(CashFlowLine {
                label: name,
                account_code: code,
                amount,
            });
        }
        (lines, total)
    };

    let (operating_lines, operating_total) = to_lines(operating_agg);
    let (investing_lines, investing_total) = to_lines(investing_agg);
    let (financing_lines, financing_total) = to_lines(financing_agg);

    let net_cash_change = operating_total
        .saturating_add(investing_total)
        .saturating_add(financing_total);
    let ending_cash_balance = opening_cash_balance.saturating_add(net_cash_change);

    Ok(CashFlowReport {
        start_date: start_date.trim().to_string(),
        end_date: end_date.trim().to_string(),
        opening_cash_balance,
        operating_lines,
        operating_total,
        investing_lines,
        investing_total,
        financing_lines,
        financing_total,
        net_cash_change,
        ending_cash_balance,
    })
}

// ============================================================================
// 5. GENERAL LEDGER DETAIL (BUKU BESAR)
// ============================================================================

pub fn generate_general_ledger(
    conn: &Connection,
    account_id: Option<i64>,
    start_date: &str,
    end_date: &str,
) -> AppResult<GeneralLedgerReport> {
    let all_accounts = load_detail_accounts(conn)?;
    let target_accounts: Vec<DetailAccountRow> = match account_id {
        Some(id) => all_accounts.into_iter().filter(|a| a.id == id).collect(),
        None => all_accounts,
    };

    let prior_map = if start_date.trim().is_empty() {
        HashMap::new()
    } else {
        sum_posted_by_account(conn, None, Some(start_date.trim()), true)?
    };

    let mut sections = Vec::new();

    for acc in target_accounts {
        let (pd, pc) = prior_map.get(&acc.id).copied().unwrap_or((0, 0));
        let opening_balance = acc
            .opening_balance
            .saturating_add(normal_balance_delta(&acc.classification, pd, pc)?);

        let mut stmt = conn.prepare(
            "SELECT jl.id, je.id, je.date, je.journal_no, je.reference_no,
                    CASE WHEN jl.line_memo != '' THEN jl.line_memo ELSE je.memo END,
                    c.name, je.source_module, jl.debit, jl.credit
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             LEFT JOIN cards c ON c.id = je.card_id
             WHERE jl.account_id = ?1
               AND je.status = 'Posted'
               AND (?2 = '' OR je.date >= ?2)
               AND (?3 = '' OR je.date <= ?3)
             ORDER BY je.date ASC, je.id ASC, jl.id ASC",
        )?;

        let rows = stmt.query_map(params![acc.id, start_date.trim(), end_date.trim()], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, Option<String>>(6)?,
                r.get::<_, String>(7)?,
                r.get::<_, i64>(8)?,
                r.get::<_, i64>(9)?,
            ))
        })?;

        let mut lines = Vec::new();
        let mut running = opening_balance;
        let mut total_debit: i64 = 0;
        let mut total_credit: i64 = 0;

        for row in rows {
            let (line_id, je_id, date, jno, ref_no, memo, card_name, src, debit, credit) = row?;
            let delta = normal_balance_delta(&acc.classification, debit, credit)?;
            running = running.saturating_add(delta);
            total_debit = total_debit.saturating_add(debit);
            total_credit = total_credit.saturating_add(credit);

            lines.push(GeneralLedgerLine {
                line_id,
                journal_entry_id: je_id,
                date,
                journal_no: jno,
                reference_no: ref_no,
                memo,
                card_name,
                source_module: src,
                debit,
                credit,
                running_balance: running,
            });
        }

        // Include account if specifically requested OR has opening balance or period activity
        if account_id.is_some() || opening_balance != 0 || !lines.is_empty() {
            sections.push(GeneralLedgerAccountSection {
                account_id: acc.id,
                code: acc.code,
                name: acc.name,
                classification: acc.classification,
                opening_balance,
                total_debit,
                total_credit,
                ending_balance: running,
                lines,
            });
        }
    }

    Ok(GeneralLedgerReport {
        start_date: start_date.trim().to_string(),
        end_date: end_date.trim().to_string(),
        accounts: sections,
    })
}

// ============================================================================
// 6. RECEIVABLES & PAYABLES AGING (UMUR PIUTANG & UTANG)
// ============================================================================

fn generate_aging_internal(
    conn: &Connection,
    kind: &str,
    as_of_date: &str,
) -> AppResult<AgingReport> {
    let as_of = parse_naive_date(as_of_date).ok_or_else(|| {
        AppError::Validation("As-of date must be formatted as YYYY-MM-DD.".to_string())
    })?;

    let sql = if kind == "AR" {
        "SELECT s.card_id, c.card_code, c.name, s.date, s.due_date, s.total_amount - s.amount_paid
         FROM sales s
         JOIN cards c ON c.id = s.card_id
         WHERE s.doc_type = 'Invoice'
           AND s.status = 'Open'
           AND s.date <= ?1
           AND (s.total_amount - s.amount_paid) > 0
         ORDER BY c.name ASC"
    } else {
        "SELECT p.card_id, c.card_code, c.name, p.date, p.due_date, p.total_amount - p.amount_paid
         FROM purchases p
         JOIN cards c ON c.id = p.card_id
         WHERE p.doc_type = 'Bill'
           AND p.status = 'Open'
           AND p.date <= ?1
           AND (p.total_amount - p.amount_paid) > 0
         ORDER BY c.name ASC"
    };

    let mut stmt = conn.prepare(sql)?;
    let raw_rows = stmt.query_map(params![as_of_date.trim()], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, String>(4)?,
            r.get::<_, i64>(5)?,
        ))
    })?;

    let mut by_card: BTreeMap<(String, i64), AgingCardRow> = BTreeMap::new();

    for row in raw_rows {
        let (card_id, card_code, card_name, doc_date, due_date, balance) = row?;
        let effective_due = parse_naive_date(&due_date)
            .or_else(|| parse_naive_date(&doc_date))
            .unwrap_or(as_of);
        let overdue_days = (as_of - effective_due).num_days();

        let entry = by_card
            .entry((card_name.clone(), card_id))
            .or_insert_with(|| AgingCardRow {
                card_id,
                card_code,
                card_name,
                current: 0,
                days_1_30: 0,
                days_31_60: 0,
                days_61_90: 0,
                days_over_90: 0,
                total_due: 0,
                open_doc_count: 0,
            });

        if overdue_days <= 0 {
            entry.current = entry.current.saturating_add(balance);
        } else if overdue_days <= 30 {
            entry.days_1_30 = entry.days_1_30.saturating_add(balance);
        } else if overdue_days <= 60 {
            entry.days_31_60 = entry.days_31_60.saturating_add(balance);
        } else if overdue_days <= 90 {
            entry.days_61_90 = entry.days_61_90.saturating_add(balance);
        } else {
            entry.days_over_90 = entry.days_over_90.saturating_add(balance);
        }
        entry.total_due = entry.total_due.saturating_add(balance);
        entry.open_doc_count += 1;
    }

    let mut rows = Vec::new();
    let mut total_current: i64 = 0;
    let mut total_1_30: i64 = 0;
    let mut total_31_60: i64 = 0;
    let mut total_61_90: i64 = 0;
    let mut total_over_90: i64 = 0;
    let mut grand_total: i64 = 0;

    for (_, r) in by_card {
        total_current = total_current.saturating_add(r.current);
        total_1_30 = total_1_30.saturating_add(r.days_1_30);
        total_31_60 = total_31_60.saturating_add(r.days_31_60);
        total_61_90 = total_61_90.saturating_add(r.days_61_90);
        total_over_90 = total_over_90.saturating_add(r.days_over_90);
        grand_total = grand_total.saturating_add(r.total_due);
        rows.push(r);
    }

    Ok(AgingReport {
        kind: kind.to_string(),
        as_of_date: as_of_date.trim().to_string(),
        rows,
        total_current,
        total_1_30,
        total_31_60,
        total_61_90,
        total_over_90,
        grand_total,
    })
}

pub fn generate_ar_aging(conn: &Connection, as_of_date: &str) -> AppResult<AgingReport> {
    generate_aging_internal(conn, "AR", as_of_date)
}

pub fn generate_ap_aging(conn: &Connection, as_of_date: &str) -> AppResult<AgingReport> {
    generate_aging_internal(conn, "AP", as_of_date)
}

// ============================================================================
// 7. INVENTORY VALUATION SUMMARY
// ============================================================================

pub fn generate_inventory_valuation(conn: &Connection) -> AppResult<InventoryValuationReport> {
    let mut stmt = conn.prepare(
        "SELECT i.id, i.item_code, i.name, i.unit,
                COALESCE(a.code, '—'), i.asset_account_id,
                i.quantity_on_hand, i.average_cost, i.total_value
         FROM items i
         LEFT JOIN accounts a ON a.id = i.asset_account_id
         WHERE i.is_inventoried = 1
         ORDER BY i.item_code ASC",
    )?;

    let mut rows = Vec::new();
    let mut total_inventory_value: i64 = 0;
    let mut asset_account_ids: HashSet<i64> = HashSet::new();

    let iter = stmt.query_map([], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, String>(4)?,
            r.get::<_, Option<i64>>(5)?,
            r.get::<_, f64>(6)?,
            r.get::<_, i64>(7)?,
            r.get::<_, i64>(8)?,
        ))
    })?;

    for item in iter {
        let (id, code, name, unit, acc_code, acc_id, qty, avg_cost, total_val) = item?;
        if let Some(aid) = acc_id {
            asset_account_ids.insert(aid);
        }
        total_inventory_value = total_inventory_value.saturating_add(total_val);
        rows.push(InventoryValuationRow {
            item_id: id,
            item_code: code,
            name,
            unit,
            asset_account_code: acc_code,
            quantity_on_hand: qty,
            average_cost: avg_cost,
            total_value: total_val,
        });
    }

    // If no inventoried items exist yet, compare against default 1-1300 if present
    let mut gl_inventory_balance: i64 = 0;
    if asset_account_ids.is_empty() {
        if let Some(bal) = conn
            .query_row(
                "SELECT current_balance FROM accounts WHERE code = '1-1300' LIMIT 1",
                [],
                |r| r.get::<_, i64>(0),
            )
            .optional()?
        {
            gl_inventory_balance = bal;
        }
    } else {
        for aid in asset_account_ids {
            let bal: i64 = conn
                .query_row(
                    "SELECT current_balance FROM accounts WHERE id = ?1",
                    params![aid],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            gl_inventory_balance = gl_inventory_balance.saturating_add(bal);
        }
    }

    let variance = total_inventory_value.saturating_sub(gl_inventory_balance);

    Ok(InventoryValuationReport {
        rows,
        total_inventory_value,
        gl_inventory_balance,
        variance,
        is_reconciled: variance == 0,
    })
}

// ============================================================================
// 8. FINANCIAL ANALYTICS DASHBOARD
// ============================================================================

pub fn get_financial_analytics(
    conn: &Connection,
    fiscal_year: i32,
) -> AppResult<FinancialAnalytics> {
    let month_labels = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let year_start = format!("{:04}-01-01", fiscal_year);
    let year_end = format!("{:04}-12-31", fiscal_year);

    let accounts = load_detail_accounts(conn)?;
    let bank_ids: HashSet<i64> = accounts
        .iter()
        .filter(|a| a.sub_type == "Bank")
        .map(|a| a.id)
        .collect();

    // Opening cash prior to fiscal year
    let prior_cash_map = sum_posted_by_account(conn, None, Some(&year_start), true)?;
    let mut running_cash: i64 = 0;
    for acc in &accounts {
        if bank_ids.contains(&acc.id) {
            let (pd, pc) = prior_cash_map.get(&acc.id).copied().unwrap_or((0, 0));
            running_cash = running_cash
                .saturating_add(acc.opening_balance)
                .saturating_add(pd.saturating_sub(pc));
        }
    }

    let mut monthly = Vec::with_capacity(12);
    for m in 1..=12_u32 {
        let m_start = format!("{:04}-{:02}-01", fiscal_year, m);
        let m_end = format!("{:04}-{:02}-31", fiscal_year, m);

        let pnl = generate_profit_and_loss(conn, &m_start, &m_end)?;
        let revenue = pnl.total_income.saturating_add(pnl.total_other_income);
        let expense = pnl
            .total_cogs
            .saturating_add(pnl.total_expense)
            .saturating_add(pnl.total_other_expense);

        let (inflow, outflow): (i64, i64) = conn.query_row(
            "SELECT COALESCE(SUM(jl.debit), 0), COALESCE(SUM(jl.credit), 0)
             FROM journal_lines jl
             JOIN journal_entries je ON je.id = jl.journal_entry_id
             JOIN accounts a ON a.id = jl.account_id
             WHERE je.status = 'Posted'
               AND a.sub_type = 'Bank'
               AND je.date >= ?1 AND je.date <= ?2",
            params![m_start, m_end],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;

        running_cash = running_cash.saturating_add(inflow.saturating_sub(outflow));

        monthly.push(MonthlyTrendPoint {
            month: m,
            label: month_labels[(m - 1) as usize].to_string(),
            revenue,
            expense,
            net_profit: pnl.net_profit,
            cash_inflow: inflow,
            cash_outflow: outflow,
            ending_cash: running_cash,
        });
    }

    // Top 5 Customers
    let mut cust_stmt = conn.prepare(
        "SELECT s.card_id, c.card_code, c.name, COALESCE(SUM(s.total_amount), 0), COUNT(s.id)
         FROM sales s
         JOIN cards c ON c.id = s.card_id
         WHERE s.doc_type = 'Invoice' AND s.status != 'Void'
           AND s.date >= ?1 AND s.date <= ?2
         GROUP BY s.card_id
         ORDER BY SUM(s.total_amount) DESC
         LIMIT 5",
    )?;
    let top_customers: Vec<TopCustomerStat> = cust_stmt
        .query_map(params![year_start, year_end], |r| {
            Ok(TopCustomerStat {
                card_id: r.get(0)?,
                card_code: r.get(1)?,
                name: r.get(2)?,
                total_sales: r.get(3)?,
                invoice_count: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // Top 5 Best-Selling Items
    let mut item_stmt = conn.prepare(
        "SELECT sl.item_id, i.item_code, i.name, i.unit,
                COALESCE(SUM(sl.quantity), 0.0), COALESCE(SUM(sl.line_total), 0)
         FROM sale_lines sl
         JOIN sales s ON s.id = sl.sale_id
         JOIN items i ON i.id = sl.item_id
         WHERE s.doc_type = 'Invoice' AND s.status != 'Void'
           AND sl.item_id IS NOT NULL
           AND s.date >= ?1 AND s.date <= ?2
         GROUP BY sl.item_id
         ORDER BY SUM(sl.line_total) DESC
         LIMIT 5",
    )?;
    let top_items: Vec<TopItemStat> = item_stmt
        .query_map(params![year_start, year_end], |r| {
            Ok(TopItemStat {
                item_id: r.get(0)?,
                item_code: r.get(1)?,
                name: r.get(2)?,
                unit: r.get(3)?,
                qty_sold: r.get(4)?,
                total_revenue: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // YTD Ratios & Current Ratio
    let ytd_pnl = generate_profit_and_loss(conn, &year_start, &year_end)?;
    let mut current_assets: i64 = 0;
    let mut current_liabilities: i64 = 0;
    for acc in &accounts {
        if acc.classification == "Asset"
            && matches!(
                acc.sub_type.as_str(),
                "Bank" | "AccountsReceivable" | "OtherCurrentAsset"
            )
        {
            current_assets = current_assets.saturating_add(acc.current_balance);
        }
        if acc.classification == "Liability"
            && matches!(
                acc.sub_type.as_str(),
                "CreditCard" | "AccountsPayable" | "OtherCurrentLiability"
            )
        {
            current_liabilities = current_liabilities.saturating_add(acc.current_balance);
        }
    }

    let total_ar: i64 = conn.query_row(
        "SELECT COALESCE(SUM(
            CASE
                WHEN doc_type = 'Invoice' THEN total_amount - amount_paid
                WHEN doc_type = 'CreditNote' THEN -total_amount
                ELSE 0
            END
         ), 0)
         FROM sales
         WHERE status != 'Void' AND journal_entry_id IS NOT NULL",
        [],
        |r| r.get(0),
    )?;
    let total_ap: i64 = conn.query_row(
        "SELECT COALESCE(SUM(
            CASE
                WHEN doc_type = 'Bill' THEN total_amount - amount_paid
                WHEN doc_type = 'DebitNote' THEN -total_amount
                ELSE 0
            END
         ), 0)
         FROM purchases
         WHERE status != 'Void' AND journal_entry_id IS NOT NULL",
        [],
        |r| r.get(0),
    )?;

    Ok(FinancialAnalytics {
        fiscal_year,
        monthly,
        top_customers,
        top_items,
        gross_margin_bps: ytd_pnl.gross_margin_bps,
        net_margin_bps: ytd_pnl.net_margin_bps,
        current_ratio_bps: ratio_bps(current_assets, current_liabilities),
        total_ar,
        total_ap,
        total_revenue_ytd: ytd_pnl.total_income,
        net_profit_ytd: ytd_pnl.net_profit,
    })
}

// ============================================================================
// 9. COMPANY DATA AUDITOR (MYOB-STYLE 6-POINT INTEGRITY CHECKER)
// ============================================================================

pub fn run_company_data_auditor(
    conn: &Connection,
    as_of_date: &str,
) -> AppResult<CompanyAuditReport> {
    let mut checks: Vec<AuditCheck> = Vec::new();

    // Check 1: Trial Balance Equilibrium
    let tb = generate_trial_balance(conn, "", as_of_date)?;
    let tb_var = tb.total_ending_debit.saturating_sub(tb.total_ending_credit);
    checks.push(AuditCheck {
        id: "trial_balance".to_string(),
        title: "Trial Balance Equilibrium (Debits = Credits)".to_string(),
        status: if tb.is_balanced { "Pass" } else { "Error" }.to_string(),
        summary: if tb.is_balanced {
            "All posted journal entries and opening balances are in exact balance.".to_string()
        } else {
            "Trial Balance ending debits do not equal ending credits.".to_string()
        },
        detail: format!("Audited {} active detail accounts as of {}.", tb.rows.len(), as_of_date),
        expected_amount: Some(tb.total_ending_debit),
        actual_amount: Some(tb.total_ending_credit),
        variance: Some(tb_var),
    });

    // Check 2: Balance Sheet Equilibrium
    let bs = generate_balance_sheet(conn, as_of_date)?;
    let bs_var = bs.total_assets.saturating_sub(bs.total_liabilities_and_equity);
    checks.push(AuditCheck {
        id: "balance_sheet".to_string(),
        title: "Balance Sheet Equation (Assets = Liabilities + Equity)".to_string(),
        status: if bs.is_balanced { "Pass" } else { "Error" }.to_string(),
        summary: if bs.is_balanced {
            "Balance Sheet balances cleanly with dynamic Current Year Earnings.".to_string()
        } else {
            "Assets do not match Liabilities + Equity.".to_string()
        },
        detail: format!("Fiscal year start: {} through {}.", bs.fiscal_year_start, as_of_date),
        expected_amount: Some(bs.total_assets),
        actual_amount: Some(bs.total_liabilities_and_equity),
        variance: Some(bs_var),
    });

    // Check 3: AR Subsidiary (Invoices - Payments - Credit Notes) vs Linked Accounts Receivable GL
    let ar_sub: i64 = conn.query_row(
        "SELECT COALESCE(SUM(
            CASE
                WHEN doc_type = 'Invoice' THEN total_amount - amount_paid
                WHEN doc_type = 'CreditNote' THEN -total_amount
                ELSE 0
            END
         ), 0)
         FROM sales
         WHERE status != 'Void' AND journal_entry_id IS NOT NULL AND date <= ?1",
        params![as_of_date],
        |r| r.get(0),
    )?;
    let ar_gl: i64 = conn
        .query_row(
            "SELECT a.opening_balance + COALESCE(SUM(CASE WHEN je.status = 'Posted' AND je.date <= ?1 THEN jl.debit - jl.credit ELSE 0 END), 0)
             FROM linked_accounts la
             JOIN accounts a ON a.id = la.account_id
             LEFT JOIN journal_lines jl ON jl.account_id = a.id
             LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE la.link_key = 'trade_debtors'
             GROUP BY a.id",
            params![as_of_date],
            |r| r.get(0),
        )
        .optional()?
        .unwrap_or(0);
    let ar_var = ar_sub.saturating_sub(ar_gl);
    checks.push(AuditCheck {
        id: "ar_reconciliation".to_string(),
        title: "Accounts Receivable Subsidiary vs GL Control Account".to_string(),
        status: if ar_var == 0 { "Pass" } else { "Error" }.to_string(),
        summary: if ar_var == 0 {
            "Open customer invoices match the Linked Trade Debtors GL balance.".to_string()
        } else {
            "Variance detected between Open Sales Invoices and Trade Debtors GL account.".to_string()
        },
        detail: "Compares SUM(open sales remaining) against linked 'trade_debtors' GL balance.".to_string(),
        expected_amount: Some(ar_sub),
        actual_amount: Some(ar_gl),
        variance: Some(ar_var),
    });

    // Check 4: AP Subsidiary (Bills - Payments - Debit Notes) vs Linked Accounts Payable GL
    let ap_sub: i64 = conn.query_row(
        "SELECT COALESCE(SUM(
            CASE
                WHEN doc_type = 'Bill' THEN total_amount - amount_paid
                WHEN doc_type = 'DebitNote' THEN -total_amount
                ELSE 0
            END
         ), 0)
         FROM purchases
         WHERE status != 'Void' AND journal_entry_id IS NOT NULL AND date <= ?1",
        params![as_of_date],
        |r| r.get(0),
    )?;
    let ap_gl: i64 = conn
        .query_row(
            "SELECT a.opening_balance + COALESCE(SUM(CASE WHEN je.status = 'Posted' AND je.date <= ?1 THEN jl.credit - jl.debit ELSE 0 END), 0)
             FROM linked_accounts la
             JOIN accounts a ON a.id = la.account_id
             LEFT JOIN journal_lines jl ON jl.account_id = a.id
             LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id
             WHERE la.link_key = 'trade_creditors'
             GROUP BY a.id",
            params![as_of_date],
            |r| r.get(0),
        )
        .optional()?
        .unwrap_or(0);
    let ap_var = ap_sub.saturating_sub(ap_gl);
    checks.push(AuditCheck {
        id: "ap_reconciliation".to_string(),
        title: "Accounts Payable Subsidiary vs GL Control Account".to_string(),
        status: if ap_var == 0 { "Pass" } else { "Error" }.to_string(),
        summary: if ap_var == 0 {
            "Open supplier bills match the Linked Trade Creditors GL balance.".to_string()
        } else {
            "Variance detected between Open Purchase Bills and Trade Creditors GL account.".to_string()
        },
        detail: "Compares SUM(open bills remaining) against linked 'trade_creditors' GL balance.".to_string(),
        expected_amount: Some(ap_sub),
        actual_amount: Some(ap_gl),
        variance: Some(ap_var),
    });

    // Check 5: Inventory Valuation vs GL Asset Account
    let inv = generate_inventory_valuation(conn)?;
    checks.push(AuditCheck {
        id: "inventory_reconciliation".to_string(),
        title: "Inventory Valuation vs Inventory Asset GL Account".to_string(),
        status: if inv.is_reconciled { "Pass" } else { "Error" }.to_string(),
        summary: if inv.is_reconciled {
            "Total perpetual item valuation matches the Inventory Asset GL balance.".to_string()
        } else {
            "Variance detected between item valuation total and Inventory Asset GL account.".to_string()
        },
        detail: format!("Checked {} inventoried SKU(s).", inv.rows.len()),
        expected_amount: Some(inv.total_inventory_value),
        actual_amount: Some(inv.gl_inventory_balance),
        variance: Some(inv.variance),
    });

    // Check 6: Future-dated Transactions & Negative Stock
    let future_tx_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM journal_entries WHERE status = 'Posted' AND date > ?1",
        params![as_of_date],
        |r| r.get(0),
    )?;
    let neg_stock_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM items WHERE is_inventoried = 1 AND quantity_on_hand < -0.000001",
        [],
        |r| r.get(0),
    )?;
    let hygiene_ok = future_tx_count == 0 && neg_stock_count == 0;
    checks.push(AuditCheck {
        id: "data_hygiene".to_string(),
        title: "Future-Dated Transactions & Negative Stock Scan".to_string(),
        status: if hygiene_ok { "Pass" } else { "Warning" }.to_string(),
        summary: if hygiene_ok {
            "No future-dated postings or negative inventory quantities detected.".to_string()
        } else {
            format!(
                "Found {} future-dated entry(s) and {} negative stock item(s).",
                future_tx_count, neg_stock_count
            )
        },
        detail: format!(
            "Checked posted journals dated after {} and inventoried stock balances.",
            as_of_date
        ),
        expected_amount: None,
        actual_amount: None,
        variance: None,
    });

    let pass_count = checks.iter().filter(|c| c.status == "Pass").count() as i64;
    let warning_count = checks.iter().filter(|c| c.status == "Warning").count() as i64;
    let error_count = checks.iter().filter(|c| c.status == "Error").count() as i64;

    let overall_status = if error_count > 0 {
        "Error"
    } else if warning_count > 0 {
        "Warning"
    } else {
        "Pass"
    }
    .to_string();

    Ok(CompanyAuditReport {
        as_of_date: as_of_date.trim().to_string(),
        overall_status,
        pass_count,
        warning_count,
        error_count,
        checks,
    })
}

// ============================================================================
// 10. GLOBAL FIND TRANSACTIONS
// ============================================================================

pub fn find_transactions(
    conn: &Connection,
    q: FindTransactionsQuery,
) -> AppResult<Vec<FoundTransactionRow>> {
    let search = q.search.unwrap_or_default().trim().to_lowercase();
    let search_like = format!("%{}%", search);
    let source = q.source_module.unwrap_or_default();
    let start_date = q.start_date.unwrap_or_default();
    let end_date = q.end_date.unwrap_or_default();
    let acc_id = q.account_id.unwrap_or(0);
    let card_id = q.card_id.unwrap_or(0);
    let has_exact_amount = q.exact_amount.is_some();
    let exact_amount = q.exact_amount.unwrap_or(0);

    let mut stmt = conn.prepare(
        "SELECT je.id, je.journal_no, je.date, je.reference_no, je.source_module,
                c.name, je.memo, je.status, COALESCE(SUM(jl.debit), 0) AS total_amount
         FROM journal_entries je
         LEFT JOIN cards c ON c.id = je.card_id
         LEFT JOIN journal_lines jl ON jl.journal_entry_id = je.id
         WHERE (?1 = '' OR LOWER(je.journal_no) LIKE ?2 OR LOWER(je.reference_no) LIKE ?2
                OR LOWER(je.memo) LIKE ?2 OR LOWER(COALESCE(c.name, '')) LIKE ?2)
           AND (?3 = '' OR ?3 = 'All' OR je.source_module = ?3)
           AND (?4 = '' OR je.date >= ?4)
           AND (?5 = '' OR je.date <= ?5)
           AND (?6 = 0 OR je.card_id = ?6)
           AND (?7 = 0 OR EXISTS (
                SELECT 1 FROM journal_lines jl2 WHERE jl2.journal_entry_id = je.id AND jl2.account_id = ?7
           ))
         GROUP BY je.id
         HAVING (?8 = 0 OR total_amount = ?9 OR EXISTS (
                SELECT 1 FROM journal_lines jl3
                WHERE jl3.journal_entry_id = je.id AND (jl3.debit = ?9 OR jl3.credit = ?9)
         ))
         ORDER BY je.date DESC, je.id DESC
         LIMIT 200",
    )?;

    let rows = stmt.query_map(
        params![
            search,
            search_like,
            source,
            start_date,
            end_date,
            card_id,
            acc_id,
            if has_exact_amount { 1 } else { 0 },
            exact_amount
        ],
        |r| {
            Ok(FoundTransactionRow {
                journal_entry_id: r.get(0)?,
                journal_no: r.get(1)?,
                date: r.get(2)?,
                reference_no: r.get(3)?,
                source_module: r.get(4)?,
                card_name: r.get(5)?,
                memo: r.get(6)?,
                status: r.get(7)?,
                total_amount: r.get(8)?,
            })
        },
    )?;

    let mut list = Vec::new();
    for r in rows {
        list.push(r?);
    }
    Ok(list)
}

// ============================================================================
// 11. COMMAND CENTRE TO DO LIST
// ============================================================================

pub fn get_todo_list(conn: &Connection, as_of_date: &str) -> AppResult<ToDoListSummary> {
    let as_of = parse_naive_date(as_of_date).unwrap_or_else(|| Utc::now().date_naive());

    let mut inv_stmt = conn.prepare(
        "SELECT s.id, s.invoice_no, s.card_id, c.name, s.due_date, s.total_amount - s.amount_paid
         FROM sales s
         JOIN cards c ON c.id = s.card_id
         WHERE s.doc_type = 'Invoice' AND s.status = 'Open'
           AND s.due_date != '' AND s.due_date < ?1
           AND (s.total_amount - s.amount_paid) > 0
         ORDER BY s.due_date ASC
         LIMIT 20",
    )?;
    let overdue_invoices: Vec<OverdueDocumentItem> = inv_stmt
        .query_map(params![as_of_date], |r| {
            let due_str: String = r.get(4)?;
            let days = parse_naive_date(&due_str)
                .map(|d| (as_of - d).num_days().max(1))
                .unwrap_or(1);
            Ok(OverdueDocumentItem {
                id: r.get(0)?,
                doc_no: r.get(1)?,
                card_id: r.get(2)?,
                card_name: r.get(3)?,
                due_date: due_str,
                days_overdue: days,
                balance_due: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut bill_stmt = conn.prepare(
        "SELECT p.id, p.bill_no, p.card_id, c.name, p.due_date, p.total_amount - p.amount_paid
         FROM purchases p
         JOIN cards c ON c.id = p.card_id
         WHERE p.doc_type = 'Bill' AND p.status = 'Open'
           AND p.due_date != '' AND p.due_date < ?1
           AND (p.total_amount - p.amount_paid) > 0
         ORDER BY p.due_date ASC
         LIMIT 20",
    )?;
    let overdue_bills: Vec<OverdueDocumentItem> = bill_stmt
        .query_map(params![as_of_date], |r| {
            let due_str: String = r.get(4)?;
            let days = parse_naive_date(&due_str)
                .map(|d| (as_of - d).num_days().max(1))
                .unwrap_or(1);
            Ok(OverdueDocumentItem {
                id: r.get(0)?,
                doc_no: r.get(1)?,
                card_id: r.get(2)?,
                card_name: r.get(3)?,
                due_date: due_str,
                days_overdue: days,
                balance_due: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stock_stmt = conn.prepare(
        "SELECT id, item_code, name, unit, quantity_on_hand, min_stock_level
         FROM items
         WHERE is_inventoried = 1 AND is_active = 1
           AND min_stock_level > 0 AND quantity_on_hand <= min_stock_level
         ORDER BY quantity_on_hand ASC
         LIMIT 20",
    )?;
    let low_stock_items: Vec<LowStockAlertItem> = stock_stmt
        .query_map([], |r| {
            Ok(LowStockAlertItem {
                item_id: r.get(0)?,
                item_code: r.get(1)?,
                name: r.get(2)?,
                unit: r.get(3)?,
                quantity_on_hand: r.get(4)?,
                min_stock_level: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(ToDoListSummary {
        overdue_invoices,
        overdue_bills,
        low_stock_items,
    })
}

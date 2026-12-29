use crate::error::AppResult;
use crate::sync::ensure_server_id;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotCompany {
    pub id: i64,
    pub name: String,
    pub address: String,
    pub phone: String,
    pub email: String,
    pub npwp: String,
    pub currency_code: String,
    pub fiscal_year: i64,
    pub last_month_of_fiscal_year: i64,
    pub conversion_month: i64,
    pub accounting_periods: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotAccount {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub account_type: String,
    pub classification: String,
    pub sub_type: String,
    pub parent_id: Option<i64>,
    pub opening_balance: i64,
    pub current_balance: i64,
    pub is_active: i64,
    pub is_locked: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotTaxCode {
    pub id: i64,
    pub code: String,
    pub description: String,
    pub rate_bps: i64,
    pub tax_collected_account_id: Option<i64>,
    pub tax_paid_account_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotLinkedAccount {
    pub id: i64,
    pub category: String,
    pub link_key: String,
    pub account_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotCurrency {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub symbol: String,
    pub exchange_rate_to_base: i64,
    pub is_base: i64,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotCard {
    pub id: i64,
    pub card_code: String,
    pub card_type: String,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub address: String,
    pub npwp: String,
    pub credit_limit: i64,
    pub payment_terms_days: i64,
    pub is_active: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotItem {
    pub id: i64,
    pub item_code: String,
    pub name: String,
    pub description: String,
    pub unit: String,
    pub is_bought: i64,
    pub is_sold: i64,
    pub is_inventoried: i64,
    pub cost_of_sales_account_id: Option<i64>,
    pub income_account_id: Option<i64>,
    pub asset_account_id: Option<i64>,
    pub standard_buy_price: i64,
    pub standard_sell_price: i64,
    pub tax_code_buy_id: Option<i64>,
    pub tax_code_sell_id: Option<i64>,
    pub quantity_on_hand: f64,
    pub average_cost: i64,
    pub total_value: i64,
    pub min_stock_level: f64,
    pub is_active: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotFiscalLock {
    pub id: i64,
    pub lock_date: String,
    pub closing_journal_id: Option<i64>,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotJournalEntry {
    pub id: i64,
    pub journal_no: String,
    pub date: String,
    pub memo: String,
    pub source_module: String,
    pub is_posted: i64,
    pub created_at: String,
    pub card_id: Option<i64>,
    pub reference_no: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotJournalLine {
    pub id: i64,
    pub journal_entry_id: i64,
    pub account_id: i64,
    pub debit: i64,
    pub credit: i64,
    pub tax_code_id: Option<i64>,
    pub line_memo: String,
    pub is_reconciled: i64,
    pub reconciliation_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotSale {
    pub id: i64,
    pub invoice_no: String,
    pub card_id: i64,
    pub doc_type: String,
    pub layout: String,
    pub date: String,
    pub due_date: String,
    pub memo: String,
    pub is_tax_inclusive: i64,
    pub subtotal: i64,
    pub tax_total: i64,
    pub total_amount: i64,
    pub amount_paid: i64,
    pub status: String,
    pub journal_entry_id: Option<i64>,
    pub currency_code: String,
    pub exchange_rate_to_base: i64,
    pub foreign_total_amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotSaleLine {
    pub id: i64,
    pub sale_id: i64,
    pub item_id: Option<i64>,
    pub account_id: Option<i64>,
    pub description: String,
    pub quantity: f64,
    pub unit_price: i64,
    pub discount_bps: i64,
    pub tax_code_id: Option<i64>,
    pub line_total: i64,
    pub cogs_unit_cost: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotPurchase {
    pub id: i64,
    pub bill_no: String,
    pub card_id: i64,
    pub doc_type: String,
    pub layout: String,
    pub date: String,
    pub due_date: String,
    pub memo: String,
    pub is_tax_inclusive: i64,
    pub subtotal: i64,
    pub tax_total: i64,
    pub total_amount: i64,
    pub amount_paid: i64,
    pub status: String,
    pub journal_entry_id: Option<i64>,
    pub currency_code: String,
    pub exchange_rate_to_base: i64,
    pub foreign_total_amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotPurchaseLine {
    pub id: i64,
    pub purchase_id: i64,
    pub item_id: Option<i64>,
    pub account_id: Option<i64>,
    pub description: String,
    pub quantity: f64,
    pub unit_cost: i64,
    pub discount_bps: i64,
    pub tax_code_id: Option<i64>,
    pub line_total: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotPayment {
    pub id: i64,
    pub payment_no: String,
    pub payment_type: String,
    pub card_id: i64,
    pub bank_account_id: i64,
    pub date: String,
    pub amount: i64,
    pub memo: String,
    pub journal_entry_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotPaymentAllocation {
    pub id: i64,
    pub payment_id: i64,
    pub sale_id: Option<i64>,
    pub purchase_id: Option<i64>,
    pub amount_applied: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotInventoryMovement {
    pub id: i64,
    pub item_id: i64,
    pub date: String,
    pub movement_type: String,
    pub reference_no: String,
    pub quantity_change: f64,
    pub unit_cost: i64,
    pub total_cost_change: i64,
    pub balance_qty: f64,
    pub balance_avg_cost: i64,
    pub journal_entry_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncSnapshot {
    pub server_id: String,
    pub latest_seq: i64,
    pub generated_at: String,
    pub companies: Vec<SnapshotCompany>,
    pub accounts: Vec<SnapshotAccount>,
    pub tax_codes: Vec<SnapshotTaxCode>,
    pub linked_accounts: Vec<SnapshotLinkedAccount>,
    pub currencies: Vec<SnapshotCurrency>,
    pub cards: Vec<SnapshotCard>,
    pub items: Vec<SnapshotItem>,
    pub fiscal_locks: Vec<SnapshotFiscalLock>,
    pub journal_entries: Vec<SnapshotJournalEntry>,
    pub journal_lines: Vec<SnapshotJournalLine>,
    pub sales: Vec<SnapshotSale>,
    pub sale_lines: Vec<SnapshotSaleLine>,
    pub purchases: Vec<SnapshotPurchase>,
    pub purchase_lines: Vec<SnapshotPurchaseLine>,
    pub payments: Vec<SnapshotPayment>,
    pub payment_allocations: Vec<SnapshotPaymentAllocation>,
    pub inventory_movements: Vec<SnapshotInventoryMovement>,
}

fn query_all<T, F>(conn: &Connection, sql: &str, f: F) -> AppResult<Vec<T>>
where
    F: FnMut(&rusqlite::Row<'_>) -> rusqlite::Result<T>,
{
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], f)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

/// Exports a clean, read-only JSON snapshot of master data & ledger state from the Admin server.
/// Never exports user password hashes, device tokens, or pairing tokens.
pub fn export_snapshot(conn: &Connection) -> AppResult<SyncSnapshot> {
    let server_id = ensure_server_id(conn)?;
    let latest_seq: i64 = conn
        .query_row("SELECT COALESCE(MAX(seq), 0) FROM sync_changelog", [], |r| {
            r.get(0)
        })
        .optional()?
        .unwrap_or(0);

    let companies = query_all(
        conn,
        "SELECT id, name, address, phone, email, npwp, currency_code, fiscal_year,
                last_month_of_fiscal_year, conversion_month, accounting_periods, created_at
         FROM companies ORDER BY id ASC",
        |r| {
            Ok(SnapshotCompany {
                id: r.get(0)?,
                name: r.get(1)?,
                address: r.get(2)?,
                phone: r.get(3)?,
                email: r.get(4)?,
                npwp: r.get(5)?,
                currency_code: r.get(6)?,
                fiscal_year: r.get(7)?,
                last_month_of_fiscal_year: r.get(8)?,
                conversion_month: r.get(9)?,
                accounting_periods: r.get(10)?,
                created_at: r.get(11)?,
            })
        },
    )?;

    let accounts = query_all(
        conn,
        "SELECT id, code, name, account_type, classification, sub_type, parent_id,
                opening_balance, current_balance, is_active, is_locked
         FROM accounts ORDER BY id ASC",
        |r| {
            Ok(SnapshotAccount {
                id: r.get(0)?,
                code: r.get(1)?,
                name: r.get(2)?,
                account_type: r.get(3)?,
                classification: r.get(4)?,
                sub_type: r.get(5)?,
                parent_id: r.get(6)?,
                opening_balance: r.get(7)?,
                current_balance: r.get(8)?,
                is_active: r.get(9)?,
                is_locked: r.get(10)?,
            })
        },
    )?;

    let tax_codes = query_all(
        conn,
        "SELECT id, code, description, rate_bps, tax_collected_account_id, tax_paid_account_id
         FROM tax_codes ORDER BY id ASC",
        |r| {
            Ok(SnapshotTaxCode {
                id: r.get(0)?,
                code: r.get(1)?,
                description: r.get(2)?,
                rate_bps: r.get(3)?,
                tax_collected_account_id: r.get(4)?,
                tax_paid_account_id: r.get(5)?,
            })
        },
    )?;

    let linked_accounts = query_all(
        conn,
        "SELECT id, category, link_key, account_id FROM linked_accounts ORDER BY id ASC",
        |r| {
            Ok(SnapshotLinkedAccount {
                id: r.get(0)?,
                category: r.get(1)?,
                link_key: r.get(2)?,
                account_id: r.get(3)?,
            })
        },
    )?;

    let currencies = query_all(
        conn,
        "SELECT id, code, name, symbol, exchange_rate_to_base, is_base, updated_at
         FROM currencies ORDER BY id ASC",
        |r| {
            Ok(SnapshotCurrency {
                id: r.get(0)?,
                code: r.get(1)?,
                name: r.get(2)?,
                symbol: r.get(3)?,
                exchange_rate_to_base: r.get(4)?,
                is_base: r.get(5)?,
                updated_at: r.get(6)?,
            })
        },
    )?;

    let cards = query_all(
        conn,
        "SELECT id, card_code, card_type, name, phone, email, address, npwp,
                credit_limit, payment_terms_days, is_active, created_at
         FROM cards ORDER BY id ASC",
        |r| {
            Ok(SnapshotCard {
                id: r.get(0)?,
                card_code: r.get(1)?,
                card_type: r.get(2)?,
                name: r.get(3)?,
                phone: r.get(4)?,
                email: r.get(5)?,
                address: r.get(6)?,
                npwp: r.get(7)?,
                credit_limit: r.get(8)?,
                payment_terms_days: r.get(9)?,
                is_active: r.get(10)?,
                created_at: r.get(11)?,
            })
        },
    )?;

    let items = query_all(
        conn,
        "SELECT id, item_code, name, description, unit, is_bought, is_sold, is_inventoried,
                cost_of_sales_account_id, income_account_id, asset_account_id,
                standard_buy_price, standard_sell_price, tax_code_buy_id, tax_code_sell_id,
                quantity_on_hand, average_cost, total_value, min_stock_level, is_active
         FROM items ORDER BY id ASC",
        |r| {
            Ok(SnapshotItem {
                id: r.get(0)?,
                item_code: r.get(1)?,
                name: r.get(2)?,
                description: r.get(3)?,
                unit: r.get(4)?,
                is_bought: r.get(5)?,
                is_sold: r.get(6)?,
                is_inventoried: r.get(7)?,
                cost_of_sales_account_id: r.get(8)?,
                income_account_id: r.get(9)?,
                asset_account_id: r.get(10)?,
                standard_buy_price: r.get(11)?,
                standard_sell_price: r.get(12)?,
                tax_code_buy_id: r.get(13)?,
                tax_code_sell_id: r.get(14)?,
                quantity_on_hand: r.get(15)?,
                average_cost: r.get(16)?,
                total_value: r.get(17)?,
                min_stock_level: r.get(18)?,
                is_active: r.get(19)?,
            })
        },
    )?;

    let fiscal_locks = query_all(
        conn,
        "SELECT id, lock_date, closing_journal_id, notes, created_at
         FROM fiscal_locks ORDER BY id ASC",
        |r| {
            Ok(SnapshotFiscalLock {
                id: r.get(0)?,
                lock_date: r.get(1)?,
                closing_journal_id: r.get(2)?,
                notes: r.get(3)?,
                created_at: r.get(4)?,
            })
        },
    )?;

    let journal_entries = query_all(
        conn,
        "SELECT id, journal_no, date, memo, source_module, is_posted, created_at,
                card_id, reference_no, status
         FROM journal_entries ORDER BY id ASC",
        |r| {
            Ok(SnapshotJournalEntry {
                id: r.get(0)?,
                journal_no: r.get(1)?,
                date: r.get(2)?,
                memo: r.get(3)?,
                source_module: r.get(4)?,
                is_posted: r.get(5)?,
                created_at: r.get(6)?,
                card_id: r.get(7)?,
                reference_no: r.get(8)?,
                status: r.get(9)?,
            })
        },
    )?;

    let journal_lines = query_all(
        conn,
        "SELECT id, journal_entry_id, account_id, debit, credit, tax_code_id,
                line_memo, is_reconciled, reconciliation_id
         FROM journal_lines ORDER BY id ASC",
        |r| {
            Ok(SnapshotJournalLine {
                id: r.get(0)?,
                journal_entry_id: r.get(1)?,
                account_id: r.get(2)?,
                debit: r.get(3)?,
                credit: r.get(4)?,
                tax_code_id: r.get(5)?,
                line_memo: r.get(6)?,
                is_reconciled: r.get(7)?,
                reconciliation_id: r.get(8)?,
            })
        },
    )?;

    let sales = query_all(
        conn,
        "SELECT id, invoice_no, card_id, doc_type, layout, date, due_date, memo,
                is_tax_inclusive, subtotal, tax_total, total_amount, amount_paid,
                status, journal_entry_id, currency_code, exchange_rate_to_base, foreign_total_amount
         FROM sales ORDER BY id ASC",
        |r| {
            Ok(SnapshotSale {
                id: r.get(0)?,
                invoice_no: r.get(1)?,
                card_id: r.get(2)?,
                doc_type: r.get(3)?,
                layout: r.get(4)?,
                date: r.get(5)?,
                due_date: r.get(6)?,
                memo: r.get(7)?,
                is_tax_inclusive: r.get(8)?,
                subtotal: r.get(9)?,
                tax_total: r.get(10)?,
                total_amount: r.get(11)?,
                amount_paid: r.get(12)?,
                status: r.get(13)?,
                journal_entry_id: r.get(14)?,
                currency_code: r.get(15)?,
                exchange_rate_to_base: r.get(16)?,
                foreign_total_amount: r.get(17)?,
            })
        },
    )?;

    let sale_lines = query_all(
        conn,
        "SELECT id, sale_id, item_id, account_id, description, quantity, unit_price,
                discount_bps, tax_code_id, line_total, cogs_unit_cost
         FROM sale_lines ORDER BY id ASC",
        |r| {
            Ok(SnapshotSaleLine {
                id: r.get(0)?,
                sale_id: r.get(1)?,
                item_id: r.get(2)?,
                account_id: r.get(3)?,
                description: r.get(4)?,
                quantity: r.get(5)?,
                unit_price: r.get(6)?,
                discount_bps: r.get(7)?,
                tax_code_id: r.get(8)?,
                line_total: r.get(9)?,
                cogs_unit_cost: r.get(10)?,
            })
        },
    )?;

    let purchases = query_all(
        conn,
        "SELECT id, bill_no, card_id, doc_type, layout, date, due_date, memo,
                is_tax_inclusive, subtotal, tax_total, total_amount, amount_paid,
                status, journal_entry_id, currency_code, exchange_rate_to_base, foreign_total_amount
         FROM purchases ORDER BY id ASC",
        |r| {
            Ok(SnapshotPurchase {
                id: r.get(0)?,
                bill_no: r.get(1)?,
                card_id: r.get(2)?,
                doc_type: r.get(3)?,
                layout: r.get(4)?,
                date: r.get(5)?,
                due_date: r.get(6)?,
                memo: r.get(7)?,
                is_tax_inclusive: r.get(8)?,
                subtotal: r.get(9)?,
                tax_total: r.get(10)?,
                total_amount: r.get(11)?,
                amount_paid: r.get(12)?,
                status: r.get(13)?,
                journal_entry_id: r.get(14)?,
                currency_code: r.get(15)?,
                exchange_rate_to_base: r.get(16)?,
                foreign_total_amount: r.get(17)?,
            })
        },
    )?;

    let purchase_lines = query_all(
        conn,
        "SELECT id, purchase_id, item_id, account_id, description, quantity, unit_cost,
                discount_bps, tax_code_id, line_total
         FROM purchase_lines ORDER BY id ASC",
        |r| {
            Ok(SnapshotPurchaseLine {
                id: r.get(0)?,
                purchase_id: r.get(1)?,
                item_id: r.get(2)?,
                account_id: r.get(3)?,
                description: r.get(4)?,
                quantity: r.get(5)?,
                unit_cost: r.get(6)?,
                discount_bps: r.get(7)?,
                tax_code_id: r.get(8)?,
                line_total: r.get(9)?,
            })
        },
    )?;

    let payments = query_all(
        conn,
        "SELECT id, payment_no, payment_type, card_id, bank_account_id, date,
                amount, memo, journal_entry_id
         FROM payments ORDER BY id ASC",
        |r| {
            Ok(SnapshotPayment {
                id: r.get(0)?,
                payment_no: r.get(1)?,
                payment_type: r.get(2)?,
                card_id: r.get(3)?,
                bank_account_id: r.get(4)?,
                date: r.get(5)?,
                amount: r.get(6)?,
                memo: r.get(7)?,
                journal_entry_id: r.get(8)?,
            })
        },
    )?;

    let payment_allocations = query_all(
        conn,
        "SELECT id, payment_id, sale_id, purchase_id, amount_applied
         FROM payment_allocations ORDER BY id ASC",
        |r| {
            Ok(SnapshotPaymentAllocation {
                id: r.get(0)?,
                payment_id: r.get(1)?,
                sale_id: r.get(2)?,
                purchase_id: r.get(3)?,
                amount_applied: r.get(4)?,
            })
        },
    )?;

    let inventory_movements = query_all(
        conn,
        "SELECT id, item_id, date, movement_type, reference_no, quantity_change,
                unit_cost, total_cost_change, balance_qty, balance_avg_cost, journal_entry_id
         FROM inventory_movements ORDER BY id ASC",
        |r| {
            Ok(SnapshotInventoryMovement {
                id: r.get(0)?,
                item_id: r.get(1)?,
                date: r.get(2)?,
                movement_type: r.get(3)?,
                reference_no: r.get(4)?,
                quantity_change: r.get(5)?,
                unit_cost: r.get(6)?,
                total_cost_change: r.get(7)?,
                balance_qty: r.get(8)?,
                balance_avg_cost: r.get(9)?,
                journal_entry_id: r.get(10)?,
            })
        },
    )?;

    Ok(SyncSnapshot {
        server_id,
        latest_seq,
        generated_at: Utc::now().to_rfc3339(),
        companies,
        accounts,
        tax_codes,
        linked_accounts,
        currencies,
        cards,
        items,
        fiscal_locks,
        journal_entries,
        journal_lines,
        sales,
        sale_lines,
        purchases,
        purchase_lines,
        payments,
        payment_allocations,
        inventory_movements,
    })
}

/// Atomically hydrates a Client's local SQLite database from an Admin `SyncSnapshot`
/// and sets `sync_config.last_synced_seq = snapshot.latest_seq`.
pub fn apply_snapshot_to_client(conn: &mut Connection, snapshot: &SyncSnapshot) -> AppResult<()> {
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;

    let apply_res = (|| -> AppResult<()> {
        let tx = conn.transaction()?;

        // Clear existing synced domain tables (preserve users, sync_config, sync_outbox)
        tx.execute_batch(
            "DELETE FROM payment_allocations;
             DELETE FROM payments;
             DELETE FROM sale_lines;
             DELETE FROM sales;
             DELETE FROM purchase_lines;
             DELETE FROM purchases;
             DELETE FROM inventory_movements;
             DELETE FROM fiscal_locks;
             DELETE FROM journal_lines;
             DELETE FROM journal_entries;
             DELETE FROM bank_reconciliations;
             DELETE FROM items;
             DELETE FROM cards;
             DELETE FROM linked_accounts;
             DELETE FROM tax_codes;
             DELETE FROM currencies;
             DELETE FROM accounts;
             DELETE FROM companies;",
        )?;

        for c in &snapshot.companies {
            tx.execute(
                "INSERT INTO companies (
                    id, name, address, phone, email, npwp, currency_code, fiscal_year,
                    last_month_of_fiscal_year, conversion_month, accounting_periods, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    c.id,
                    c.name,
                    c.address,
                    c.phone,
                    c.email,
                    c.npwp,
                    c.currency_code,
                    c.fiscal_year,
                    c.last_month_of_fiscal_year,
                    c.conversion_month,
                    c.accounting_periods,
                    c.created_at
                ],
            )?;
        }

        for a in &snapshot.accounts {
            tx.execute(
                "INSERT INTO accounts (
                    id, code, name, account_type, classification, sub_type, parent_id,
                    opening_balance, current_balance, is_active, is_locked
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    a.id,
                    a.code,
                    a.name,
                    a.account_type,
                    a.classification,
                    a.sub_type,
                    a.parent_id,
                    a.opening_balance,
                    a.current_balance,
                    a.is_active,
                    a.is_locked
                ],
            )?;
        }

        for t in &snapshot.tax_codes {
            tx.execute(
                "INSERT INTO tax_codes (
                    id, code, description, rate_bps, tax_collected_account_id, tax_paid_account_id
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    t.id,
                    t.code,
                    t.description,
                    t.rate_bps,
                    t.tax_collected_account_id,
                    t.tax_paid_account_id
                ],
            )?;
        }

        for la in &snapshot.linked_accounts {
            tx.execute(
                "INSERT INTO linked_accounts (id, category, link_key, account_id)
                 VALUES (?1, ?2, ?3, ?4)",
                params![la.id, la.category, la.link_key, la.account_id],
            )?;
        }

        for cur in &snapshot.currencies {
            tx.execute(
                "INSERT INTO currencies (
                    id, code, name, symbol, exchange_rate_to_base, is_base, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    cur.id,
                    cur.code,
                    cur.name,
                    cur.symbol,
                    cur.exchange_rate_to_base,
                    cur.is_base,
                    cur.updated_at
                ],
            )?;
        }

        for card in &snapshot.cards {
            tx.execute(
                "INSERT INTO cards (
                    id, card_code, card_type, name, phone, email, address, npwp,
                    credit_limit, payment_terms_days, is_active, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    card.id,
                    card.card_code,
                    card.card_type,
                    card.name,
                    card.phone,
                    card.email,
                    card.address,
                    card.npwp,
                    card.credit_limit,
                    card.payment_terms_days,
                    card.is_active,
                    card.created_at
                ],
            )?;
        }

        for item in &snapshot.items {
            tx.execute(
                "INSERT INTO items (
                    id, item_code, name, description, unit, is_bought, is_sold, is_inventoried,
                    cost_of_sales_account_id, income_account_id, asset_account_id,
                    standard_buy_price, standard_sell_price, tax_code_buy_id, tax_code_sell_id,
                    quantity_on_hand, average_cost, total_value, min_stock_level, is_active
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)",
                params![
                    item.id,
                    item.item_code,
                    item.name,
                    item.description,
                    item.unit,
                    item.is_bought,
                    item.is_sold,
                    item.is_inventoried,
                    item.cost_of_sales_account_id,
                    item.income_account_id,
                    item.asset_account_id,
                    item.standard_buy_price,
                    item.standard_sell_price,
                    item.tax_code_buy_id,
                    item.tax_code_sell_id,
                    item.quantity_on_hand,
                    item.average_cost,
                    item.total_value,
                    item.min_stock_level,
                    item.is_active
                ],
            )?;
        }

        for je in &snapshot.journal_entries {
            tx.execute(
                "INSERT INTO journal_entries (
                    id, journal_no, date, memo, source_module, is_posted, created_at,
                    card_id, reference_no, status
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    je.id,
                    je.journal_no,
                    je.date,
                    je.memo,
                    je.source_module,
                    je.is_posted,
                    je.created_at,
                    je.card_id,
                    je.reference_no,
                    je.status
                ],
            )?;
        }

        for jl in &snapshot.journal_lines {
            tx.execute(
                "INSERT INTO journal_lines (
                    id, journal_entry_id, account_id, debit, credit, tax_code_id,
                    line_memo, is_reconciled, reconciliation_id
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    jl.id,
                    jl.journal_entry_id,
                    jl.account_id,
                    jl.debit,
                    jl.credit,
                    jl.tax_code_id,
                    jl.line_memo,
                    jl.is_reconciled,
                    jl.reconciliation_id
                ],
            )?;
        }

        for lock in &snapshot.fiscal_locks {
            tx.execute(
                "INSERT INTO fiscal_locks (
                    id, lock_date, closed_by_user_id, closing_journal_id, notes, created_at
                ) VALUES (?1, ?2, NULL, ?3, ?4, ?5)",
                params![
                    lock.id,
                    lock.lock_date,
                    lock.closing_journal_id,
                    lock.notes,
                    lock.created_at
                ],
            )?;
        }

        for s in &snapshot.sales {
            tx.execute(
                "INSERT INTO sales (
                    id, invoice_no, card_id, doc_type, layout, date, due_date, memo,
                    is_tax_inclusive, subtotal, tax_total, total_amount, amount_paid,
                    status, journal_entry_id, currency_code, exchange_rate_to_base, foreign_total_amount
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                params![
                    s.id,
                    s.invoice_no,
                    s.card_id,
                    s.doc_type,
                    s.layout,
                    s.date,
                    s.due_date,
                    s.memo,
                    s.is_tax_inclusive,
                    s.subtotal,
                    s.tax_total,
                    s.total_amount,
                    s.amount_paid,
                    s.status,
                    s.journal_entry_id,
                    s.currency_code,
                    s.exchange_rate_to_base,
                    s.foreign_total_amount
                ],
            )?;
        }

        for sl in &snapshot.sale_lines {
            tx.execute(
                "INSERT INTO sale_lines (
                    id, sale_id, item_id, account_id, description, quantity, unit_price,
                    discount_bps, tax_code_id, line_total, cogs_unit_cost
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    sl.id,
                    sl.sale_id,
                    sl.item_id,
                    sl.account_id,
                    sl.description,
                    sl.quantity,
                    sl.unit_price,
                    sl.discount_bps,
                    sl.tax_code_id,
                    sl.line_total,
                    sl.cogs_unit_cost
                ],
            )?;
        }

        for p in &snapshot.purchases {
            tx.execute(
                "INSERT INTO purchases (
                    id, bill_no, card_id, doc_type, layout, date, due_date, memo,
                    is_tax_inclusive, subtotal, tax_total, total_amount, amount_paid,
                    status, journal_entry_id, currency_code, exchange_rate_to_base, foreign_total_amount
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                params![
                    p.id,
                    p.bill_no,
                    p.card_id,
                    p.doc_type,
                    p.layout,
                    p.date,
                    p.due_date,
                    p.memo,
                    p.is_tax_inclusive,
                    p.subtotal,
                    p.tax_total,
                    p.total_amount,
                    p.amount_paid,
                    p.status,
                    p.journal_entry_id,
                    p.currency_code,
                    p.exchange_rate_to_base,
                    p.foreign_total_amount
                ],
            )?;
        }

        for pl in &snapshot.purchase_lines {
            tx.execute(
                "INSERT INTO purchase_lines (
                    id, purchase_id, item_id, account_id, description, quantity, unit_cost,
                    discount_bps, tax_code_id, line_total
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    pl.id,
                    pl.purchase_id,
                    pl.item_id,
                    pl.account_id,
                    pl.description,
                    pl.quantity,
                    pl.unit_cost,
                    pl.discount_bps,
                    pl.tax_code_id,
                    pl.line_total
                ],
            )?;
        }

        for pmt in &snapshot.payments {
            tx.execute(
                "INSERT INTO payments (
                    id, payment_no, payment_type, card_id, bank_account_id, date,
                    amount, memo, journal_entry_id
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    pmt.id,
                    pmt.payment_no,
                    pmt.payment_type,
                    pmt.card_id,
                    pmt.bank_account_id,
                    pmt.date,
                    pmt.amount,
                    pmt.memo,
                    pmt.journal_entry_id
                ],
            )?;
        }

        for pa in &snapshot.payment_allocations {
            tx.execute(
                "INSERT INTO payment_allocations (id, payment_id, sale_id, purchase_id, amount_applied)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![
                    pa.id,
                    pa.payment_id,
                    pa.sale_id,
                    pa.purchase_id,
                    pa.amount_applied
                ],
            )?;
        }

        for mv in &snapshot.inventory_movements {
            tx.execute(
                "INSERT INTO inventory_movements (
                    id, item_id, date, movement_type, reference_no, quantity_change,
                    unit_cost, total_cost_change, balance_qty, balance_avg_cost, journal_entry_id
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    mv.id,
                    mv.item_id,
                    mv.date,
                    mv.movement_type,
                    mv.reference_no,
                    mv.quantity_change,
                    mv.unit_cost,
                    mv.total_cost_change,
                    mv.balance_qty,
                    mv.balance_avg_cost,
                    mv.journal_entry_id
                ],
            )?;
        }

        let now = Utc::now().to_rfc3339();
        tx.execute(
            "UPDATE sync_config SET last_synced_seq = ?1, updated_at = ?2 WHERE id = 1",
            params![snapshot.latest_seq, now],
        )?;

        tx.commit()?;
        Ok(())
    })();

    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    apply_res
}

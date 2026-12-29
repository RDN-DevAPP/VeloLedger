use crate::error::AppResult;
use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;

const SCHEMA_V1: &str = r#"
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    npwp TEXT NOT NULL DEFAULT '',
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    fiscal_year INTEGER NOT NULL,
    last_month_of_fiscal_year INTEGER NOT NULL DEFAULT 12 CHECK (last_month_of_fiscal_year BETWEEN 1 AND 12),
    conversion_month INTEGER NOT NULL DEFAULT 1 CHECK (conversion_month BETWEEN 1 AND 12),
    accounting_periods INTEGER NOT NULL DEFAULT 12 CHECK (accounting_periods IN (12, 13)),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    account_type TEXT NOT NULL CHECK (account_type IN ('Header', 'Detail')),
    classification TEXT NOT NULL CHECK (classification IN (
        'Asset',
        'Liability',
        'Equity',
        'Income',
        'CostOfSales',
        'Expense',
        'OtherIncome',
        'OtherExpense'
    )),
    sub_type TEXT NOT NULL DEFAULT '',
    parent_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    opening_balance INTEGER NOT NULL DEFAULT 0,
    current_balance INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    is_locked INTEGER NOT NULL DEFAULT 0 CHECK (is_locked IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_accounts_classification ON accounts(classification);
CREATE INDEX IF NOT EXISTS idx_accounts_parent_id ON accounts(parent_id);
CREATE INDEX IF NOT EXISTS idx_accounts_code ON accounts(code);

CREATE TABLE IF NOT EXISTS tax_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (rate_bps >= 0 AND rate_bps <= 10000),
    tax_collected_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    tax_paid_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS linked_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL CHECK (category IN ('Accounts', 'Sales', 'Purchases')),
    link_key TEXT NOT NULL UNIQUE,
    account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_linked_accounts_category ON linked_accounts(category);

CREATE TABLE IF NOT EXISTS journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    journal_no TEXT NOT NULL UNIQUE,
    date TEXT NOT NULL,
    memo TEXT NOT NULL DEFAULT '',
    source_module TEXT NOT NULL DEFAULT 'General',
    is_posted INTEGER NOT NULL DEFAULT 0 CHECK (is_posted IN (0, 1)),
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries(date);

CREATE TABLE IF NOT EXISTS journal_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    debit INTEGER NOT NULL DEFAULT 0 CHECK (debit >= 0),
    credit INTEGER NOT NULL DEFAULT 0 CHECK (credit >= 0),
    tax_code_id INTEGER REFERENCES tax_codes(id) ON DELETE RESTRICT,
    line_memo TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entry_id ON journal_lines(journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account_id ON journal_lines(account_id);
"#;

const SCHEMA_V2_TABLES: &str = r#"
CREATE TABLE IF NOT EXISTS cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_code TEXT NOT NULL UNIQUE,
    card_type TEXT NOT NULL CHECK (card_type IN ('Customer', 'Supplier', 'Employee', 'Personal')),
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    npwp TEXT NOT NULL DEFAULT '',
    credit_limit INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
    payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cards_type ON cards(card_type);
CREATE INDEX IF NOT EXISTS idx_cards_code ON cards(card_code);

CREATE TABLE IF NOT EXISTS bank_reconciliations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    statement_date TEXT NOT NULL,
    statement_balance INTEGER NOT NULL,
    reconciled_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bank_reconciliations_account_id ON bank_reconciliations(account_id);
"#;

fn table_has_column(conn: &Connection, table: &str, column: &str) -> AppResult<bool> {
    let pragma = match table {
        "journal_entries" => "PRAGMA table_info(journal_entries)",
        "journal_lines" => "PRAGMA table_info(journal_lines)",
        "sales" => "PRAGMA table_info(sales)",
        "purchases" => "PRAGMA table_info(purchases)",
        "sync_config" => "PRAGMA table_info(sync_config)",
        other => {
            return Err(crate::error::AppError::Internal(format!(
                "Unsupported migration table inspection '{}'",
                other
            )));
        }
    };
    let mut stmt = conn.prepare(pragma)?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let name: String = row.get(1)?;
        if name == column {
            return Ok(true);
        }
    }
    Ok(false)
}

fn ensure_column(conn: &Connection, table: &str, column: &str, alter_sql: &str) -> AppResult<()> {
    if !table_has_column(conn, table, column)? {
        conn.execute_batch(alter_sql)?;
    }
    Ok(())
}

pub fn run_migrations(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(SCHEMA_V1)?;
    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version) VALUES (1)",
        [],
    )?;

    // Stage 2: Card File, Bank Reconciliations, and Journal enhancements
    conn.execute_batch(SCHEMA_V2_TABLES)?;

    ensure_column(
        conn,
        "journal_entries",
        "card_id",
        "ALTER TABLE journal_entries ADD COLUMN card_id INTEGER REFERENCES cards(id) ON DELETE RESTRICT;",
    )?;
    ensure_column(
        conn,
        "journal_entries",
        "reference_no",
        "ALTER TABLE journal_entries ADD COLUMN reference_no TEXT NOT NULL DEFAULT '';",
    )?;
    ensure_column(
        conn,
        "journal_entries",
        "status",
        "ALTER TABLE journal_entries ADD COLUMN status TEXT NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Void'));",
    )?;

    ensure_column(
        conn,
        "journal_lines",
        "is_reconciled",
        "ALTER TABLE journal_lines ADD COLUMN is_reconciled INTEGER NOT NULL DEFAULT 0 CHECK (is_reconciled IN (0, 1));",
    )?;
    ensure_column(
        conn,
        "journal_lines",
        "reconciliation_id",
        "ALTER TABLE journal_lines ADD COLUMN reconciliation_id INTEGER REFERENCES bank_reconciliations(id) ON DELETE SET NULL;",
    )?;

    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_journal_entries_card_id ON journal_entries(card_id);
         CREATE INDEX IF NOT EXISTS idx_journal_entries_source ON journal_entries(source_module);
         CREATE INDEX IF NOT EXISTS idx_journal_entries_status ON journal_entries(status);
         CREATE INDEX IF NOT EXISTS idx_journal_lines_reconciled ON journal_lines(account_id, is_reconciled);",
    )?;

    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version) VALUES (2)",
        [],
    )?;

    // Stage 3: Inventory Master, Stock Movements, Sales, Purchases, and Payments
    conn.execute_batch(SCHEMA_V3)?;
    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version) VALUES (3)",
        [],
    )?;

    // Stage 5: Users, RBAC, Audit Trail, Multi-Currency & Fiscal Period Locks
    conn.execute_batch(SCHEMA_V4)?;

    ensure_column(
        conn,
        "sales",
        "currency_code",
        "ALTER TABLE sales ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'IDR';",
    )?;
    ensure_column(
        conn,
        "sales",
        "exchange_rate_to_base",
        "ALTER TABLE sales ADD COLUMN exchange_rate_to_base INTEGER NOT NULL DEFAULT 10000;",
    )?;
    ensure_column(
        conn,
        "sales",
        "foreign_total_amount",
        "ALTER TABLE sales ADD COLUMN foreign_total_amount INTEGER NOT NULL DEFAULT 0;",
    )?;

    ensure_column(
        conn,
        "purchases",
        "currency_code",
        "ALTER TABLE purchases ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'IDR';",
    )?;
    ensure_column(
        conn,
        "purchases",
        "exchange_rate_to_base",
        "ALTER TABLE purchases ADD COLUMN exchange_rate_to_base INTEGER NOT NULL DEFAULT 10000;",
    )?;
    ensure_column(
        conn,
        "purchases",
        "foreign_total_amount",
        "ALTER TABLE purchases ADD COLUMN foreign_total_amount INTEGER NOT NULL DEFAULT 0;",
    )?;

    // Seed default currencies idempotently (exchange_rate_to_base scaled by 10,000)
    conn.execute_batch(
        "INSERT OR IGNORE INTO currencies (code, name, symbol, exchange_rate_to_base, is_base, updated_at)
         VALUES
            ('IDR', 'Indonesian Rupiah', 'Rp', 10000, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
            ('USD', 'US Dollar', '$', 160000000, 0, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
            ('SGD', 'Singapore Dollar', 'S$', 120000000, 0, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
            ('AUD', 'Australian Dollar', 'A$', 105000000, 0, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));",
    )?;

    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version) VALUES (4)",
        [],
    )?;

    // Sync Stage 1 & 2: Decentralized Hub-and-Spoke Sync schema
    conn.execute_batch(SCHEMA_V5)?;
    ensure_column(
        conn,
        "sync_config",
        "fallback_urls",
        "ALTER TABLE sync_config ADD COLUMN fallback_urls TEXT;",
    )?;

    let device_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT OR IGNORE INTO sync_config (
            id, mode, server_id, device_id, device_prefix,
            server_url, listen_port, auth_token_hash, client_bearer_token,
            last_synced_seq, updated_at
        ) VALUES (1, 'standalone', '', ?1, 'ADM', NULL, 8787, NULL, NULL, 0, ?2)",
        params![device_id, now],
    )?;

    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version) VALUES (5)",
        [],
    )?;

    Ok(())
}

const SCHEMA_V3: &str = r#"
CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT 'Pcs',
    is_bought INTEGER NOT NULL DEFAULT 1 CHECK (is_bought IN (0, 1)),
    is_sold INTEGER NOT NULL DEFAULT 1 CHECK (is_sold IN (0, 1)),
    is_inventoried INTEGER NOT NULL DEFAULT 1 CHECK (is_inventoried IN (0, 1)),
    cost_of_sales_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    income_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    asset_account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    standard_buy_price INTEGER NOT NULL DEFAULT 0 CHECK (standard_buy_price >= 0),
    standard_sell_price INTEGER NOT NULL DEFAULT 0 CHECK (standard_sell_price >= 0),
    tax_code_buy_id INTEGER REFERENCES tax_codes(id) ON DELETE RESTRICT,
    tax_code_sell_id INTEGER REFERENCES tax_codes(id) ON DELETE RESTRICT,
    quantity_on_hand REAL NOT NULL DEFAULT 0.0,
    average_cost INTEGER NOT NULL DEFAULT 0 CHECK (average_cost >= 0),
    total_value INTEGER NOT NULL DEFAULT 0,
    min_stock_level REAL NOT NULL DEFAULT 0.0,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_items_code ON items(item_code);
CREATE INDEX IF NOT EXISTS idx_items_inventoried ON items(is_inventoried);

CREATE TABLE IF NOT EXISTS inventory_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    date TEXT NOT NULL,
    movement_type TEXT NOT NULL CHECK (movement_type IN (
        'Purchase', 'Sale', 'PurchaseReturn', 'SaleReturn', 'Adjustment', 'StockOpname'
    )),
    reference_no TEXT NOT NULL DEFAULT '',
    quantity_change REAL NOT NULL,
    unit_cost INTEGER NOT NULL DEFAULT 0,
    total_cost_change INTEGER NOT NULL DEFAULT 0,
    balance_qty REAL NOT NULL DEFAULT 0.0,
    balance_avg_cost INTEGER NOT NULL DEFAULT 0,
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements(item_id, date);

CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_no TEXT NOT NULL UNIQUE,
    card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('Quote', 'Order', 'Invoice', 'CreditNote')),
    layout TEXT NOT NULL CHECK (layout IN ('Item', 'Service')),
    date TEXT NOT NULL,
    due_date TEXT NOT NULL DEFAULT '',
    memo TEXT NOT NULL DEFAULT '',
    is_tax_inclusive INTEGER NOT NULL DEFAULT 0 CHECK (is_tax_inclusive IN (0, 1)),
    subtotal INTEGER NOT NULL DEFAULT 0,
    tax_total INTEGER NOT NULL DEFAULT 0,
    total_amount INTEGER NOT NULL DEFAULT 0,
    amount_paid INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Draft', 'Open', 'Paid', 'Closed', 'Void')),
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sales_card ON sales(card_id);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales(doc_type, status);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);

CREATE TABLE IF NOT EXISTS sale_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE RESTRICT,
    account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    description TEXT NOT NULL DEFAULT '',
    quantity REAL NOT NULL DEFAULT 1.0,
    unit_price INTEGER NOT NULL DEFAULT 0,
    discount_bps INTEGER NOT NULL DEFAULT 0 CHECK (discount_bps >= 0 AND discount_bps <= 10000),
    tax_code_id INTEGER REFERENCES tax_codes(id) ON DELETE RESTRICT,
    line_total INTEGER NOT NULL DEFAULT 0,
    cogs_unit_cost INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sale_lines_sale ON sale_lines(sale_id);

CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_no TEXT NOT NULL UNIQUE,
    card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('Quote', 'Order', 'Bill', 'DebitNote')),
    layout TEXT NOT NULL CHECK (layout IN ('Item', 'Service')),
    date TEXT NOT NULL,
    due_date TEXT NOT NULL DEFAULT '',
    memo TEXT NOT NULL DEFAULT '',
    is_tax_inclusive INTEGER NOT NULL DEFAULT 0 CHECK (is_tax_inclusive IN (0, 1)),
    subtotal INTEGER NOT NULL DEFAULT 0,
    tax_total INTEGER NOT NULL DEFAULT 0,
    total_amount INTEGER NOT NULL DEFAULT 0,
    amount_paid INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Draft', 'Open', 'Paid', 'Closed', 'Void')),
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_purchases_card ON purchases(card_id);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(doc_type, status);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date);

CREATE TABLE IF NOT EXISTS purchase_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE RESTRICT,
    account_id INTEGER REFERENCES accounts(id) ON DELETE RESTRICT,
    description TEXT NOT NULL DEFAULT '',
    quantity REAL NOT NULL DEFAULT 1.0,
    unit_cost INTEGER NOT NULL DEFAULT 0,
    discount_bps INTEGER NOT NULL DEFAULT 0 CHECK (discount_bps >= 0 AND discount_bps <= 10000),
    tax_code_id INTEGER REFERENCES tax_codes(id) ON DELETE RESTRICT,
    line_total INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_purchase_lines_purchase ON purchase_lines(purchase_id);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_no TEXT NOT NULL UNIQUE,
    payment_type TEXT NOT NULL CHECK (payment_type IN ('CustomerReceipt', 'SupplierPayment')),
    card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
    bank_account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    date TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    memo TEXT NOT NULL DEFAULT '',
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_payments_card ON payments(card_id);
CREATE INDEX IF NOT EXISTS idx_payments_type ON payments(payment_type, date);

CREATE TABLE IF NOT EXISTS payment_allocations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    sale_id INTEGER REFERENCES sales(id) ON DELETE RESTRICT,
    purchase_id INTEGER REFERENCES purchases(id) ON DELETE RESTRICT,
    amount_applied INTEGER NOT NULL CHECK (amount_applied > 0)
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment ON payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_sale ON payment_allocations(sale_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_purchase ON payment_allocations(purchase_id);
"#;

const SCHEMA_V4: &str = r#"
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('Admin', 'Accountant', 'Cashier', 'Viewer')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
    last_login_at TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);

CREATE TABLE IF NOT EXISTS currencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    symbol TEXT NOT NULL,
    exchange_rate_to_base INTEGER NOT NULL DEFAULT 10000 CHECK (exchange_rate_to_base > 0),
    is_base INTEGER NOT NULL DEFAULT 0 CHECK (is_base IN (0, 1)),
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fiscal_locks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lock_date TEXT NOT NULL,
    closed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    closing_journal_id INTEGER REFERENCES journal_entries(id) ON DELETE RESTRICT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_fiscal_locks_date ON fiscal_locks(lock_date DESC);
"#;

const SCHEMA_V5: &str = r#"
CREATE TABLE IF NOT EXISTS sync_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL DEFAULT 'standalone' CHECK (mode IN ('standalone', 'admin_server', 'client')),
    server_id TEXT NOT NULL DEFAULT '',
    device_id TEXT NOT NULL DEFAULT '',
    device_prefix TEXT NOT NULL DEFAULT 'ADM',
    server_url TEXT,
    listen_port INTEGER NOT NULL DEFAULT 8787 CHECK (listen_port BETWEEN 1 AND 65535),
    auth_token_hash TEXT,
    client_bearer_token TEXT,
    last_synced_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_synced_seq >= 0),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sync_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL UNIQUE,
    device_name TEXT NOT NULL,
    os_platform TEXT NOT NULL CHECK (os_platform IN ('windows', 'macos', 'linux', 'android', 'ios')),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    device_prefix TEXT NOT NULL UNIQUE,
    token_hash TEXT NOT NULL,
    is_revoked INTEGER NOT NULL DEFAULT 0 CHECK (is_revoked IN (0, 1)),
    last_seen_at TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_devices_token_hash ON sync_devices(token_hash);
CREATE INDEX IF NOT EXISTS idx_sync_devices_user_id ON sync_devices(user_id);

CREATE TABLE IF NOT EXISTS sync_pairing_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_pairing_tokens_expires_at ON sync_pairing_tokens(expires_at);

CREATE TABLE IF NOT EXISTS sync_outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_uuid TEXT NOT NULL UNIQUE,
    entity_type TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'rejected')),
    error_message TEXT,
    created_at TEXT NOT NULL,
    synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sync_outbox_status ON sync_outbox(status, created_at);

CREATE TABLE IF NOT EXISTS sync_changelog (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    event_uuid TEXT NOT NULL UNIQUE,
    origin_device_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_changelog_origin ON sync_changelog(origin_device_id);
CREATE INDEX IF NOT EXISTS idx_sync_changelog_entity ON sync_changelog(entity_type, entity_id);
"#;

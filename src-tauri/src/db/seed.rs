use crate::error::AppResult;
use rusqlite::{params, Transaction};
use std::collections::HashMap;

struct SeedAccount {
    code: &'static str,
    name: &'static str,
    account_type: &'static str,
    classification: &'static str,
    sub_type: &'static str,
    parent_code: Option<&'static str>,
    is_locked: bool,
}

fn trading_and_service_coa() -> Vec<SeedAccount> {
    vec![
        // 1-xxxx ASSETS
        SeedAccount { code: "1-0000", name: "Assets (Aset)", account_type: "Header", classification: "Asset", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "1-1000", name: "Current Assets (Aset Lancar)", account_type: "Header", classification: "Asset", sub_type: "Header", parent_code: Some("1-0000"), is_locked: false },
        SeedAccount { code: "1-1100", name: "Cash & Bank (Kas & Bank)", account_type: "Header", classification: "Asset", sub_type: "Header", parent_code: Some("1-1000"), is_locked: false },
        SeedAccount { code: "1-1110", name: "Kas Kecil (Petty Cash)", account_type: "Detail", classification: "Asset", sub_type: "Bank", parent_code: Some("1-1100"), is_locked: false },
        SeedAccount { code: "1-1120", name: "Bank BCA Operasional", account_type: "Detail", classification: "Asset", sub_type: "Bank", parent_code: Some("1-1100"), is_locked: false },
        SeedAccount { code: "1-1130", name: "Bank Mandiri Giro", account_type: "Detail", classification: "Asset", sub_type: "Bank", parent_code: Some("1-1100"), is_locked: false },
        SeedAccount { code: "1-1140", name: "Dana Belum Disetor (Undeposited Funds)", account_type: "Detail", classification: "Asset", sub_type: "Bank", parent_code: Some("1-1100"), is_locked: true },
        SeedAccount { code: "1-1200", name: "Piutang Usaha (Trade Debtors)", account_type: "Detail", classification: "Asset", sub_type: "AccountsReceivable", parent_code: Some("1-1000"), is_locked: true },
        SeedAccount { code: "1-1300", name: "Persediaan Barang Dagang (Merchandise Inventory)", account_type: "Detail", classification: "Asset", sub_type: "OtherCurrentAsset", parent_code: Some("1-1000"), is_locked: false },
        SeedAccount { code: "1-1400", name: "PPN Masukan (VAT Paid)", account_type: "Detail", classification: "Asset", sub_type: "OtherCurrentAsset", parent_code: Some("1-1000"), is_locked: false },
        SeedAccount { code: "1-1500", name: "Biaya Dibayar Di Muka (Prepaid Expenses)", account_type: "Detail", classification: "Asset", sub_type: "OtherCurrentAsset", parent_code: Some("1-1000"), is_locked: false },
        SeedAccount { code: "1-2000", name: "Fixed Assets (Aset Tetap)", account_type: "Header", classification: "Asset", sub_type: "Header", parent_code: Some("1-0000"), is_locked: false },
        SeedAccount { code: "1-2100", name: "Peralatan Kantor (Office Equipment)", account_type: "Detail", classification: "Asset", sub_type: "FixedAsset", parent_code: Some("1-2000"), is_locked: false },
        SeedAccount { code: "1-2110", name: "Akumulasi Penyusutan Peralatan", account_type: "Detail", classification: "Asset", sub_type: "FixedAsset", parent_code: Some("1-2000"), is_locked: false },
        SeedAccount { code: "1-2200", name: "Kendaraan Operasional (Vehicles)", account_type: "Detail", classification: "Asset", sub_type: "FixedAsset", parent_code: Some("1-2000"), is_locked: false },
        SeedAccount { code: "1-2210", name: "Akumulasi Penyusutan Kendaraan", account_type: "Detail", classification: "Asset", sub_type: "FixedAsset", parent_code: Some("1-2000"), is_locked: false },

        // 2-xxxx LIABILITIES
        SeedAccount { code: "2-0000", name: "Liabilities (Kewajiban)", account_type: "Header", classification: "Liability", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "2-1000", name: "Current Liabilities (Kewajiban Lancar)", account_type: "Header", classification: "Liability", sub_type: "Header", parent_code: Some("2-0000"), is_locked: false },
        SeedAccount { code: "2-1100", name: "Utang Usaha (Trade Creditors)", account_type: "Detail", classification: "Liability", sub_type: "AccountsPayable", parent_code: Some("2-1000"), is_locked: true },
        SeedAccount { code: "2-1200", name: "PPN Keluaran (VAT Collected)", account_type: "Detail", classification: "Liability", sub_type: "OtherCurrentLiability", parent_code: Some("2-1000"), is_locked: false },
        SeedAccount { code: "2-1300", name: "Utang Pajak PPh (Income Tax Payable)", account_type: "Detail", classification: "Liability", sub_type: "OtherCurrentLiability", parent_code: Some("2-1000"), is_locked: false },
        SeedAccount { code: "2-1400", name: "Utang Gaji & Upah (Payroll Liabilities)", account_type: "Detail", classification: "Liability", sub_type: "OtherCurrentLiability", parent_code: Some("2-1000"), is_locked: false },
        SeedAccount { code: "2-1500", name: "Kartu Kredit Perusahaan (Corporate Credit Card)", account_type: "Detail", classification: "Liability", sub_type: "CreditCard", parent_code: Some("2-1000"), is_locked: false },
        SeedAccount { code: "2-2000", name: "Long-Term Liabilities (Kewajiban Jangka Panjang)", account_type: "Header", classification: "Liability", sub_type: "Header", parent_code: Some("2-0000"), is_locked: false },
        SeedAccount { code: "2-2100", name: "Utang Bank Jangka Panjang (Bank Loan)", account_type: "Detail", classification: "Liability", sub_type: "LongTermLiability", parent_code: Some("2-2000"), is_locked: false },

        // 3-xxxx EQUITY
        SeedAccount { code: "3-0000", name: "Equity (Ekuitas)", account_type: "Header", classification: "Equity", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "3-1100", name: "Modal Disetor (Paid-In Capital)", account_type: "Detail", classification: "Equity", sub_type: "Equity", parent_code: Some("3-0000"), is_locked: false },
        SeedAccount { code: "3-1200", name: "Prive / Dividen (Owner Drawings)", account_type: "Detail", classification: "Equity", sub_type: "Equity", parent_code: Some("3-0000"), is_locked: false },
        SeedAccount { code: "3-8000", name: "Laba Ditahan (Retained Earnings)", account_type: "Detail", classification: "Equity", sub_type: "Equity", parent_code: Some("3-0000"), is_locked: true },
        SeedAccount { code: "3-9000", name: "Laba Tahun Berjalan (Current Year Earnings)", account_type: "Detail", classification: "Equity", sub_type: "Equity", parent_code: Some("3-0000"), is_locked: true },
        SeedAccount { code: "3-9999", name: "Akun Penyeimbang Historis (Historical Balancing)", account_type: "Detail", classification: "Equity", sub_type: "Equity", parent_code: Some("3-0000"), is_locked: true },

        // 4-xxxx INCOME
        SeedAccount { code: "4-0000", name: "Income (Pendapatan)", account_type: "Header", classification: "Income", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "4-1100", name: "Penjualan Barang Dagang (Product Sales)", account_type: "Detail", classification: "Income", sub_type: "Income", parent_code: Some("4-0000"), is_locked: false },
        SeedAccount { code: "4-1200", name: "Pendapatan Jasa (Service Revenue)", account_type: "Detail", classification: "Income", sub_type: "Income", parent_code: Some("4-0000"), is_locked: false },
        SeedAccount { code: "4-1300", name: "Potongan Penjualan (Sales Discounts)", account_type: "Detail", classification: "Income", sub_type: "Income", parent_code: Some("4-0000"), is_locked: false },
        SeedAccount { code: "4-1400", name: "Retur Penjualan (Sales Returns)", account_type: "Detail", classification: "Income", sub_type: "Income", parent_code: Some("4-0000"), is_locked: false },

        // 5-xxxx COST OF SALES
        SeedAccount { code: "5-0000", name: "Cost of Sales (Harga Pokok Penjualan)", account_type: "Header", classification: "CostOfSales", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "5-1100", name: "Harga Pokok Penjualan (COGS)", account_type: "Detail", classification: "CostOfSales", sub_type: "CostOfSales", parent_code: Some("5-0000"), is_locked: false },
        SeedAccount { code: "5-1200", name: "Biaya Angkut Pembelian (Freight Paid)", account_type: "Detail", classification: "CostOfSales", sub_type: "CostOfSales", parent_code: Some("5-0000"), is_locked: false },
        SeedAccount { code: "5-1300", name: "Biaya Langsung Jasa (Direct Service Costs)", account_type: "Detail", classification: "CostOfSales", sub_type: "CostOfSales", parent_code: Some("5-0000"), is_locked: false },

        // 6-xxxx EXPENSE
        SeedAccount { code: "6-0000", name: "Expenses (Beban Operasional)", account_type: "Header", classification: "Expense", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "6-1000", name: "General & Administrative (Beban Umum & Adm)", account_type: "Header", classification: "Expense", sub_type: "Header", parent_code: Some("6-0000"), is_locked: false },
        SeedAccount { code: "6-1100", name: "Beban Gaji & Tunjangan (Salaries & Wages)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },
        SeedAccount { code: "6-1200", name: "Beban Sewa Kantor (Office Rent)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },
        SeedAccount { code: "6-1300", name: "Beban Listrik, Air & Internet (Utilities)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },
        SeedAccount { code: "6-1400", name: "Beban Perlengkapan Kantor (Office Supplies)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },
        SeedAccount { code: "6-1500", name: "Beban Pemasaran & Iklan (Marketing)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },
        SeedAccount { code: "6-1600", name: "Beban Penyusutan Aset Tetap (Depreciation)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },
        SeedAccount { code: "6-1700", name: "Beban Administrasi Bank (Bank Charges)", account_type: "Detail", classification: "Expense", sub_type: "Expense", parent_code: Some("6-1000"), is_locked: false },

        // 8-xxxx OTHER INCOME
        SeedAccount { code: "8-0000", name: "Other Income (Pendapatan Lain-Lain)", account_type: "Header", classification: "OtherIncome", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "8-1100", name: "Pendapatan Bunga Bank (Interest Income)", account_type: "Detail", classification: "OtherIncome", sub_type: "OtherIncome", parent_code: Some("8-0000"), is_locked: false },
        SeedAccount { code: "8-1200", name: "Laba Selisih Kurs (FX Gain)", account_type: "Detail", classification: "OtherIncome", sub_type: "OtherIncome", parent_code: Some("8-0000"), is_locked: false },

        // 9-xxxx OTHER EXPENSE
        SeedAccount { code: "9-0000", name: "Other Expenses (Beban Lain-Lain)", account_type: "Header", classification: "OtherExpense", sub_type: "Header", parent_code: None, is_locked: true },
        SeedAccount { code: "9-1100", name: "Beban Bunga Pinjaman (Interest Expense)", account_type: "Detail", classification: "OtherExpense", sub_type: "OtherExpense", parent_code: Some("9-0000"), is_locked: false },
        SeedAccount { code: "9-1200", name: "Rugi Selisih Kurs (FX Loss)", account_type: "Detail", classification: "OtherExpense", sub_type: "OtherExpense", parent_code: Some("9-0000"), is_locked: false },
    ]
}

fn service_only_coa() -> Vec<SeedAccount> {
    trading_and_service_coa()
        .into_iter()
        .filter(|a| !matches!(a.code, "1-1300" | "4-1100" | "4-1400" | "5-1100" | "5-1200"))
        .collect()
}

fn minimal_coa() -> Vec<SeedAccount> {
    let keep = [
        "1-0000", "1-1000", "1-1100", "1-1110", "1-1120", "1-1140", "1-1200", "1-1400",
        "2-0000", "2-1000", "2-1100", "2-1200",
        "3-0000", "3-1100", "3-8000", "3-9000", "3-9999",
        "4-0000", "4-1100", "4-1200",
        "5-0000", "5-1100",
        "6-0000", "6-1000", "6-1100", "6-1200",
        "8-0000", "8-1100",
        "9-0000", "9-1100",
    ];
    trading_and_service_coa()
        .into_iter()
        .filter(|a| keep.contains(&a.code))
        .collect()
}

pub fn seed_company_defaults(tx: &Transaction<'_>, template: &str) -> AppResult<()> {
    let accounts = match template {
        "indonesian_service" => service_only_coa(),
        "minimal" => minimal_coa(),
        _ => trading_and_service_coa(),
    };

    let mut code_to_id: HashMap<&'static str, i64> = HashMap::new();

    for acc in &accounts {
        let parent_id = acc.parent_code.and_then(|pc| code_to_id.get(pc).copied());
        tx.execute(
            "INSERT INTO accounts (
                code, name, account_type, classification, sub_type,
                parent_id, opening_balance, current_balance, is_active, is_locked
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 0, 1, ?7)",
            params![
                acc.code,
                acc.name,
                acc.account_type,
                acc.classification,
                acc.sub_type,
                parent_id,
                if acc.is_locked { 1 } else { 0 }
            ],
        )?;
        let id = tx.last_insert_rowid();
        code_to_id.insert(acc.code, id);
    }

    // Seed default Indonesian tax codes: PPN 11% (1100 bps) and NT 0% (0 bps)
    let vat_collected_id = code_to_id.get("2-1200").copied();
    let vat_paid_id = code_to_id.get("1-1400").copied();

    tx.execute(
        "INSERT INTO tax_codes (code, description, rate_bps, tax_collected_account_id, tax_paid_account_id)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            "PPN",
            "Pajak Pertambahan Nilai (VAT 11%)",
            1100_i64,
            vat_collected_id,
            vat_paid_id
        ],
    )?;

    tx.execute(
        "INSERT INTO tax_codes (code, description, rate_bps, tax_collected_account_id, tax_paid_account_id)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            "NT",
            "Not Reportable / Non-Taxable (0%)",
            0_i64,
            Option::<i64>::None,
            Option::<i64>::None
        ],
    )?;

    // Seed default Linked Accounts (Accounts & Banking, Sales, Purchases)
    let default_links: [(&str, &str, Option<&str>); 10] = [
        ("Accounts", "retained_earnings", Some("3-8000")),
        ("Accounts", "current_year_earnings", Some("3-9000")),
        ("Accounts", "historical_balancing", Some("3-9999")),
        ("Accounts", "undeposited_funds", Some("1-1140")),
        ("Sales", "trade_debtors", Some("1-1200")),
        ("Sales", "bank_for_receipts", Some("1-1120")),
        ("Sales", "sales_discounts", Some("4-1300")),
        ("Purchases", "trade_creditors", Some("2-1100")),
        ("Purchases", "bank_for_payments", Some("1-1120")),
        ("Purchases", "freight_paid", Some("5-1200")),
    ];

    for (category, link_key, acc_code) in default_links {
        let acc_id = acc_code.and_then(|c| code_to_id.get(c).copied());
        tx.execute(
            "INSERT INTO linked_accounts (category, link_key, account_id) VALUES (?1, ?2, ?3)",
            params![category, link_key, acc_id],
        )?;
    }

    Ok(())
}

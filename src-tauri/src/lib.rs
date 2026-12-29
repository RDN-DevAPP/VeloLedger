mod accounting;
mod commands;
mod db;
mod error;
mod models;
mod reports;
mod repositories;
mod security;
mod sync;

use db::Database;
use security::{ensure_default_admin, SessionState};
use sync::server::AdminServerState;
use sync::worker::{spawn_background_sync_worker, SyncWorkerState};
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
            let db_path = app_data_dir.join("veloledger.sqlite");
            let database = Database::open_at(&db_path)
                .map_err(|e| format!("Failed to initialize SQLite database: {e}"))?;
            {
                let conn = database
                    .lock()
                    .map_err(|e| format!("Failed to lock database during startup: {e}"))?;
                ensure_default_admin(&conn)
                    .map_err(|e| format!("Failed to initialize default admin user: {e}"))?;
            }
            let worker_state = SyncWorkerState::new();
            spawn_background_sync_worker(
                app.handle().clone(),
                database.clone(),
                worker_state.clone(),
            );
            app.manage(database);
            app.manage(SessionState::new());
            app.manage(AdminServerState::new());
            app.manage(worker_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Stage 1 — Company, Accounts, Tax Codes, Linked Accounts
            commands::company_commands::get_active_company,
            commands::company_commands::create_company,
            commands::company_commands::update_company,
            commands::account_commands::list_accounts,
            commands::account_commands::create_account,
            commands::account_commands::update_account,
            commands::account_commands::set_account_active,
            commands::account_commands::delete_account,
            commands::account_commands::get_opening_balance_summary,
            commands::account_commands::save_opening_balances,
            commands::tax_code_commands::list_tax_codes,
            commands::tax_code_commands::create_tax_code,
            commands::tax_code_commands::update_tax_code,
            commands::tax_code_commands::delete_tax_code,
            commands::linked_account_commands::list_linked_accounts,
            commands::linked_account_commands::upsert_linked_account,
            // Stage 2 — Card File
            commands::card_commands::list_cards,
            commands::card_commands::get_next_card_code,
            commands::card_commands::create_card,
            commands::card_commands::update_card,
            commands::card_commands::set_card_active,
            commands::card_commands::delete_card,
            commands::card_commands::list_card_transactions,
            // Stage 2 — General Journal & Transaction Journal
            commands::journal_commands::get_next_document_no,
            commands::journal_commands::record_journal_entry,
            commands::journal_commands::list_journal_entries,
            commands::journal_commands::get_journal_entry_detail,
            commands::journal_commands::void_journal_entry,
            // Stage 2 — Banking & Reconciliation
            commands::banking_commands::record_spend_money,
            commands::banking_commands::record_receive_money,
            commands::banking_commands::record_transfer_money,
            commands::banking_commands::get_bank_register,
            commands::banking_commands::get_reconciliation_workspace,
            commands::banking_commands::commit_bank_reconciliation,
            // Stage 3 — Inventory
            commands::inventory_commands::list_items,
            commands::inventory_commands::get_next_item_code,
            commands::inventory_commands::create_item,
            commands::inventory_commands::update_item,
            commands::inventory_commands::set_item_active,
            commands::inventory_commands::delete_item,
            commands::inventory_commands::list_item_movements,
            commands::inventory_commands::adjust_inventory,
            // Stage 3 — Sales
            commands::sales_commands::get_next_sale_no,
            commands::sales_commands::list_sales,
            commands::sales_commands::get_sale_detail,
            commands::sales_commands::create_sale,
            commands::sales_commands::convert_sale_to_invoice,
            // Stage 3 — Purchases
            commands::purchases_commands::get_next_purchase_no,
            commands::purchases_commands::list_purchases,
            commands::purchases_commands::get_purchase_detail,
            commands::purchases_commands::create_purchase,
            commands::purchases_commands::convert_purchase_to_bill,
            // Stage 3 — Payments
            commands::payment_commands::get_next_payment_no,
            commands::payment_commands::list_payments,
            commands::payment_commands::record_customer_payment,
            commands::payment_commands::record_supplier_payment,
            // Stage 4 — Financial Reports, Analytics, Auditor, Find & Export
            commands::report_commands::get_trial_balance,
            commands::report_commands::get_profit_and_loss,
            commands::report_commands::get_balance_sheet,
            commands::report_commands::get_cash_flow,
            commands::report_commands::get_general_ledger,
            commands::report_commands::get_ar_aging,
            commands::report_commands::get_ap_aging,
            commands::report_commands::get_inventory_valuation,
            commands::report_commands::get_financial_analytics,
            commands::report_commands::run_company_data_auditor,
            commands::report_commands::find_transactions,
            commands::report_commands::get_todo_list,
            commands::report_commands::export_report_file,
            // Stage 5 — Security, RBAC, Audit Trail, Multi-Currency, Backup/Restore & Fiscal Closing
            commands::security_commands::get_current_user,
            commands::security_commands::login_user,
            commands::security_commands::logout_user,
            commands::security_commands::change_own_password,
            commands::security_commands::list_users,
            commands::security_commands::create_user,
            commands::security_commands::update_user,
            commands::security_commands::list_audit_logs,
            commands::security_commands::list_currencies,
            commands::security_commands::upsert_currency,
            commands::security_commands::delete_currency,
            commands::fiscal_commands::list_fiscal_locks,
            commands::fiscal_commands::set_lock_date,
            commands::fiscal_commands::preview_year_end_closing,
            commands::fiscal_commands::close_fiscal_year,
            commands::fiscal_commands::get_database_info,
            commands::fiscal_commands::get_platform_storage_info,
            commands::fiscal_commands::list_local_backups,
            commands::fiscal_commands::backup_database,
            commands::fiscal_commands::restore_database,
            commands::fiscal_commands::switch_company_file,
            // Sync Stage 1 & 2 — Embedded Admin Server, One-Time Pairing, Outbox & Delta Sync
            commands::sync_commands::enable_admin_server,
            commands::sync_commands::stop_admin_server,
            commands::sync_commands::get_sync_status,
            commands::sync_commands::generate_pairing_token,
            commands::sync_commands::list_paired_devices,
            commands::sync_commands::revoke_paired_device,
            commands::sync_commands::pair_with_admin_server,
            commands::sync_commands::sync_initial_snapshot,
            commands::sync_commands::trigger_sync_now,
            commands::sync_commands::get_outbox_summary,
            commands::sync_commands::retry_rejected_outbox_item,
            commands::sync_commands::discard_rejected_outbox_item,
            commands::sync_commands::get_sync_worker_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VeloLedger application");
}

#[cfg(test)]
#[allow(clippy::inconsistent_digit_grouping)]
mod tests {
    use super::*;
    use crate::accounting::engine::{post_journal, split_tax_integer, void_journal, PostJournalPayload, PostingLine};
    use crate::models::{
        AdjustInventoryRequest, BankingAllocationLine, CommitReconciliationRequest,
        CreateAccountRequest, CreateCardRequest, CreateCompanyRequest, CreateItemRequest,
        CreatePurchaseRequest, CreateSaleRequest, CreateTaxCodeRequest, ExportCell,
        ExportReportRequest, ExportRow, FindTransactionsQuery, InventoryAdjustmentLineInput,
        JournalLineInput, OpeningBalanceItem, PaymentAllocationInput, PurchaseLineInput,
        ReceiveMoneyRequest, RecordJournalEntryRequest, RecordPaymentRequest, SaleLineInput,
        SpendMoneyRequest, TransferMoneyRequest, UpdateAccountRequest, UpsertLinkedAccountRequest,
    };
    use crate::reports::{engine as report_engine, export as report_export};
    use crate::repositories::{
        account_repo, banking_repo, card_repo, company_repo, inventory_repo, journal_repo,
        linked_account_repo, payment_repo, purchases_repo, sales_repo, tax_code_repo,
    };
    use tempfile::tempdir;

    fn sample_company_request() -> CreateCompanyRequest {
        CreateCompanyRequest {
            name: "PT Nusantara Maju Bersama".to_string(),
            address: "Jl. Jenderal Sudirman Kav. 52-53, Jakarta Selatan".to_string(),
            phone: "+62 21 5150 8899".to_string(),
            email: "finance@nusantaramaju.co.id".to_string(),
            npwp: "01.234.567.8-012.000".to_string(),
            currency_code: "IDR".to_string(),
            fiscal_year: 2026,
            last_month_of_fiscal_year: 12,
            conversion_month: 1,
            accounting_periods: 12,
            coa_template: "indonesian_trading".to_string(),
        }
    }

    #[test]
    fn setup_wizard_seeds_coa_tax_codes_linked_accounts_and_persists_across_reopen() {
        let dir = tempdir().expect("tempdir");
        let db_path = dir.path().join("veloledger_test.sqlite");

        let created_account_id: i64;
        {
            let db = Database::open_at(&db_path).expect("open db");
            let mut conn = db.lock().expect("lock");
            assert!(company_repo::get_active_company(&conn).unwrap().is_none());

            let company = company_repo::create_company(&mut conn, sample_company_request())
                .expect("create company");
            assert_eq!(company.name, "PT Nusantara Maju Bersama");
            assert_eq!(company.currency_code, "IDR");
            assert_eq!(company.accounting_periods, 12);

            let accounts = account_repo::list_accounts(&conn).expect("list accounts");
            assert!(accounts.len() >= 40, "Expected full Indonesian CoA");
            assert!(accounts.iter().any(|a| a.code == "1-1120"));
            assert!(accounts.iter().any(|a| a.code == "3-8000" && a.is_locked));
            assert!(accounts.iter().any(|a| a.code == "9-1100"));

            let taxes = tax_code_repo::list_tax_codes(&conn).expect("list tax codes");
            assert_eq!(taxes.len(), 2);
            assert!(taxes.iter().any(|t| t.code == "PPN" && t.rate_bps == 1100));
            assert!(taxes.iter().any(|t| t.code == "NT" && t.rate_bps == 0));

            let links = linked_account_repo::list_linked_accounts(&conn).expect("list links");
            assert!(links.len() >= 8);
            assert!(links
                .iter()
                .any(|l| l.link_key == "retained_earnings" && l.account_id.is_some()));

            let cash_header = accounts
                .iter()
                .find(|a| a.code == "1-1100")
                .expect("cash header");
            let added = account_repo::create_account(
                &conn,
                CreateAccountRequest {
                    code: "1-1150".to_string(),
                    name: "Bank BNI Operasional".to_string(),
                    account_type: "Detail".to_string(),
                    classification: "Asset".to_string(),
                    sub_type: "Bank".to_string(),
                    parent_id: Some(cash_header.id),
                    opening_balance: 0,
                    is_active: Some(true),
                },
            )
            .expect("create account");
            created_account_id = added.id;

            let updated = account_repo::update_account(
                &conn,
                UpdateAccountRequest {
                    id: added.id,
                    code: "1-1150".to_string(),
                    name: "Bank BNI Giro Utama".to_string(),
                    account_type: "Detail".to_string(),
                    classification: "Asset".to_string(),
                    sub_type: "Bank".to_string(),
                    parent_id: Some(cash_header.id),
                    is_active: true,
                },
            )
            .expect("update account");
            assert_eq!(updated.name, "Bank BNI Giro Utama");
        }

        {
            let db = Database::open_at(&db_path).expect("reopen db");
            let conn = db.lock().expect("lock");
            let company = company_repo::get_active_company(&conn)
                .expect("get company")
                .expect("company exists");
            assert_eq!(company.name, "PT Nusantara Maju Bersama");

            let persisted = account_repo::get_account_by_id(&conn, created_account_id)
                .expect("persisted account");
            assert_eq!(persisted.code, "1-1150");
            assert_eq!(persisted.name, "Bank BNI Giro Utama");
        }
    }

    #[test]
    fn opening_balances_enforce_zero_unallocated_integer_precision() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).expect("list");
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let payable = accounts.iter().find(|a| a.code == "2-1100").unwrap().id;
        let capital = accounts.iter().find(|a| a.code == "3-1100").unwrap().id;

        let err = account_repo::save_opening_balances(
            &mut conn,
            vec![
                OpeningBalanceItem {
                    account_id: bank_bca,
                    opening_balance: 15_000_000_000,
                },
                OpeningBalanceItem {
                    account_id: capital,
                    opening_balance: 10_000_000_000,
                },
            ],
        );
        assert!(err.is_err(), "Unbalanced opening balances must be rejected");

        let summary = account_repo::save_opening_balances(
            &mut conn,
            vec![
                OpeningBalanceItem {
                    account_id: bank_bca,
                    opening_balance: 15_000_000_000,
                },
                OpeningBalanceItem {
                    account_id: payable,
                    opening_balance: 5_000_000_000,
                },
                OpeningBalanceItem {
                    account_id: capital,
                    opening_balance: 10_000_000_000,
                },
            ],
        )
        .expect("balanced save");
        assert!(summary.is_balanced);
        assert_eq!(summary.amount_left_to_allocate, 0);
        assert_eq!(summary.total_assets, 15_000_000_000);
        assert_eq!(summary.total_liabilities, 5_000_000_000);
        assert_eq!(summary.total_equity, 10_000_000_000);

        let updated_bank = account_repo::get_account_by_id(&conn, bank_bca).unwrap();
        assert_eq!(updated_bank.opening_balance, 15_000_000_000);
        assert_eq!(updated_bank.current_balance, 15_000_000_000);
    }

    #[test]
    fn protects_locked_and_linked_accounts_from_deletion_and_supports_tax_crud() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).expect("list");
        let retained = accounts.iter().find(|a| a.code == "3-8000").unwrap().id;
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;

        assert!(account_repo::delete_account(&conn, retained).is_err());
        assert!(account_repo::delete_account(&conn, bank_bca).is_err());

        let pph = tax_code_repo::create_tax_code(
            &conn,
            CreateTaxCodeRequest {
                code: "PPH23".to_string(),
                description: "PPh Pasal 23 Jasa (2%)".to_string(),
                rate_bps: 200,
                tax_collected_account_id: None,
                tax_paid_account_id: None,
            },
        )
        .expect("create tax");
        assert_eq!(pph.rate_bps, 200);
        tax_code_repo::delete_tax_code(&conn, pph.id).expect("delete tax");

        let mandiri = accounts.iter().find(|a| a.code == "1-1130").unwrap().id;
        let updated_link = linked_account_repo::upsert_linked_account(
            &conn,
            UpsertLinkedAccountRequest {
                category: "Sales".to_string(),
                link_key: "bank_for_receipts".to_string(),
                account_id: Some(mandiri),
            },
        )
        .expect("upsert link");
        assert_eq!(updated_link.account_id, Some(mandiri));
    }

    #[test]
    fn double_entry_engine_validates_balance_rejects_headers_and_updates_normal_balances() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).expect("list");
        let asset_header = accounts.iter().find(|a| a.code == "1-1000").unwrap().id;
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let capital = accounts.iter().find(|a| a.code == "3-1100").unwrap().id;
        let rent_exp = accounts.iter().find(|a| a.code == "6-1200").unwrap().id;
        let revenue = accounts.iter().find(|a| a.code == "4-1200").unwrap().id;

        // 1. Reject unbalanced posting
        let unbalanced = post_journal(
            &mut conn,
            PostJournalPayload {
                journal_no: None,
                number_prefix: "GJ".to_string(),
                date: "2026-03-01".to_string(),
                reference_no: "REF-1".to_string(),
                memo: "Unbalanced test".to_string(),
                source_module: "General".to_string(),
                card_id: None,
                lines: vec![
                    PostingLine { account_id: bank_bca, debit: 500_000, credit: 0, tax_code_id: None, line_memo: "".to_string() },
                    PostingLine { account_id: capital, debit: 0, credit: 400_000, tax_code_id: None, line_memo: "".to_string() },
                ],
            },
        );
        assert!(unbalanced.is_err(), "Unbalanced journal must be rejected");

        // 2. Reject Header account posting
        let header_post = post_journal(
            &mut conn,
            PostJournalPayload {
                journal_no: None,
                number_prefix: "GJ".to_string(),
                date: "2026-03-01".to_string(),
                reference_no: "REF-2".to_string(),
                memo: "Header account test".to_string(),
                source_module: "General".to_string(),
                card_id: None,
                lines: vec![
                    PostingLine { account_id: asset_header, debit: 500_000, credit: 0, tax_code_id: None, line_memo: "".to_string() },
                    PostingLine { account_id: capital, debit: 0, credit: 500_000, tax_code_id: None, line_memo: "".to_string() },
                ],
            },
        );
        assert!(header_post.is_err(), "Posting to Header account must be rejected");

        // 3. Balanced posting updates debit-normal (Asset, Expense) and credit-normal (Equity, Income)
        let entry1 = post_journal(
            &mut conn,
            PostJournalPayload {
                journal_no: None,
                number_prefix: "GJ".to_string(),
                date: "2026-03-01".to_string(),
                reference_no: "CAP-01".to_string(),
                memo: "Initial capital injection".to_string(),
                source_module: "General".to_string(),
                card_id: None,
                lines: vec![
                    PostingLine { account_id: bank_bca, debit: 10_000_000_00, credit: 0, tax_code_id: None, line_memo: "Cash in".to_string() },
                    PostingLine { account_id: capital, debit: 0, credit: 10_000_000_00, tax_code_id: None, line_memo: "Paid-in capital".to_string() },
                ],
            },
        )
        .expect("post capital");
        assert_eq!(entry1.journal_no, "GJ-2026-0001");
        assert_eq!(account_repo::get_account_by_id(&conn, bank_bca).unwrap().current_balance, 10_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, capital).unwrap().current_balance, 10_000_000_00);

        // 4. Expense & Income check + Void rollback
        let entry2 = post_journal(
            &mut conn,
            PostJournalPayload {
                journal_no: None,
                number_prefix: "GJ".to_string(),
                date: "2026-03-02".to_string(),
                reference_no: "RENT-01".to_string(),
                memo: "March office rent".to_string(),
                source_module: "General".to_string(),
                card_id: None,
                lines: vec![
                    PostingLine { account_id: rent_exp, debit: 2_500_000_00, credit: 0, tax_code_id: None, line_memo: "".to_string() },
                    PostingLine { account_id: bank_bca, debit: 0, credit: 2_500_000_00, tax_code_id: None, line_memo: "".to_string() },
                ],
            },
        )
        .expect("post rent");
        assert_eq!(entry2.journal_no, "GJ-2026-0002");
        assert_eq!(account_repo::get_account_by_id(&conn, bank_bca).unwrap().current_balance, 7_500_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, rent_exp).unwrap().current_balance, 2_500_000_00);

        // Void entry2 and confirm clean rollback
        let voided = void_journal(&mut conn, entry2.id).expect("void rent");
        assert_eq!(voided.status, "Void");
        assert_eq!(account_repo::get_account_by_id(&conn, bank_bca).unwrap().current_balance, 10_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, rent_exp).unwrap().current_balance, 0);

        // Verify credit-normal income + General Journal tax auto-split
        let ppn_id = tax_code_repo::list_tax_codes(&conn)
            .unwrap()
            .into_iter()
            .find(|t| t.code == "PPN")
            .unwrap()
            .id;
        let vat_out_id = accounts.iter().find(|a| a.code == "2-1200").unwrap().id;
        let (net, tax, gross) = split_tax_integer(11_100_000_00, 1100, true).unwrap();
        assert_eq!(net, 10_000_000_00);
        assert_eq!(tax, 1_100_000_00);
        assert_eq!(gross, 11_100_000_00);

        journal_repo::record_journal_entry(
            &mut conn,
            RecordJournalEntryRequest {
                journal_no: None,
                date: "2026-03-05".to_string(),
                reference_no: "INV-01".to_string(),
                memo: "Service sale with PPN auto-split".to_string(),
                card_id: None,
                lines: vec![
                    JournalLineInput {
                        account_id: bank_bca,
                        debit: 11_100_000_00,
                        credit: 0,
                        tax_code_id: None,
                        line_memo: "Cash received".to_string(),
                        auto_split_tax: false,
                    },
                    JournalLineInput {
                        account_id: revenue,
                        debit: 0,
                        credit: 11_100_000_00,
                        tax_code_id: Some(ppn_id),
                        line_memo: "Consulting fee incl PPN".to_string(),
                        auto_split_tax: true,
                    },
                ],
            },
        )
        .expect("record with tax split");
        assert_eq!(account_repo::get_account_by_id(&conn, revenue).unwrap().current_balance, 10_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, vat_out_id).unwrap().current_balance, 1_100_000_00);
    }

    #[test]
    fn end_to_end_card_file_banking_register_and_reconciliation() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).expect("list");
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let bank_mandiri = accounts.iter().find(|a| a.code == "1-1130").unwrap().id;
        let service_rev = accounts.iter().find(|a| a.code == "4-1200").unwrap().id;
        let util_exp = accounts.iter().find(|a| a.code == "6-1300").unwrap().id;
        let vat_paid = accounts.iter().find(|a| a.code == "1-1400").unwrap().id;
        let ppn_id = tax_code_repo::list_tax_codes(&conn)
            .unwrap()
            .into_iter()
            .find(|t| t.code == "PPN")
            .unwrap()
            .id;

        // 1. Create Customer & Supplier in Card File
        let cust = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Customer".to_string(),
                name: "PT Karya Digital Indonesia".to_string(),
                phone: "+62 21 7788 9900".to_string(),
                email: "ap@karyadigital.id".to_string(),
                address: "Jakarta Pusat".to_string(),
                npwp: "02.111.222.3-014.000".to_string(),
                credit_limit: 50_000_000_00,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .expect("create customer");
        assert_eq!(cust.card_code, "CUST-001");

        let supp = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Supplier".to_string(),
                name: "PT Telkom Fiber Bisnis".to_string(),
                phone: "+62 21 5200 1100".to_string(),
                email: "billing@telkombiz.id".to_string(),
                address: "Bandung".to_string(),
                npwp: "01.000.013.1-093.000".to_string(),
                credit_limit: 0,
                payment_terms_days: 14,
                is_active: Some(true),
            },
        )
        .expect("create supplier");
        assert_eq!(supp.card_code, "SUPP-001");

        // 2. Receive Money: Rp 20.000.000,00 (tax-free) from Customer into Bank BCA
        let cr = banking_repo::record_receive_money(
            &mut conn,
            ReceiveMoneyRequest {
                deposit_to_account_id: bank_bca,
                card_id: Some(cust.id),
                date: "2026-03-10".to_string(),
                journal_no: None,
                reference_no: "TRF-IN-01".to_string(),
                memo: "Retainer payment March".to_string(),
                tax_inclusive: false,
                lines: vec![BankingAllocationLine {
                    account_id: service_rev,
                    amount: 20_000_000_00,
                    tax_code_id: None,
                    line_memo: "Monthly retainer".to_string(),
                }],
            },
        )
        .expect("receive money");
        assert_eq!(cr.journal_no, "CR-2026-0001");

        // 3. Spend Money: Rp 1.000.000,00 + PPN 11% (Rp 110.000,00) = Rp 1.110.000,00 to Supplier from Bank BCA
        let cd = banking_repo::record_spend_money(
            &mut conn,
            SpendMoneyRequest {
                pay_from_account_id: bank_bca,
                card_id: Some(supp.id),
                date: "2026-03-12".to_string(),
                journal_no: None,
                reference_no: "BILL-0312".to_string(),
                memo: "Fiber internet March".to_string(),
                tax_inclusive: false,
                lines: vec![BankingAllocationLine {
                    account_id: util_exp,
                    amount: 1_000_000_00,
                    tax_code_id: Some(ppn_id),
                    line_memo: "Dedicated internet".to_string(),
                }],
            },
        )
        .expect("spend money");
        assert_eq!(cd.journal_no, "CD-2026-0001");

        // 4. Transfer Money: Rp 5.000.000,00 from Bank BCA -> Bank Mandiri
        let tr = banking_repo::record_transfer_money(
            &mut conn,
            TransferMoneyRequest {
                from_account_id: bank_bca,
                to_account_id: bank_mandiri,
                amount: 5_000_000_00,
                date: "2026-03-15".to_string(),
                journal_no: None,
                reference_no: "INT-01".to_string(),
                memo: "Reserve transfer to Mandiri".to_string(),
            },
        )
        .expect("transfer money");
        assert_eq!(tr.journal_no, "TR-2026-0001");

        // Verify Chart of Accounts balances immediately
        // Bank BCA = +20,000,000 - 1,110,000 - 5,000,000 = 13,890,000.00
        assert_eq!(account_repo::get_account_by_id(&conn, bank_bca).unwrap().current_balance, 13_890_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, bank_mandiri).unwrap().current_balance, 5_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, service_rev).unwrap().current_balance, 20_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, util_exp).unwrap().current_balance, 1_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, vat_paid).unwrap().current_balance, 110_000_00);

        // Verify Bank Register running balances
        let register = banking_repo::get_bank_register(
            &conn,
            bank_bca,
            Some("2026-03-01".to_string()),
            Some("2026-03-31".to_string()),
        )
        .expect("bank register");
        assert_eq!(register.rows.len(), 3);
        assert_eq!(register.rows[0].running_balance, 20_000_000_00);
        assert_eq!(register.rows[1].running_balance, 18_890_000_00);
        assert_eq!(register.rows[2].running_balance, 13_890_000_00);
        assert_eq!(register.closing_balance, 13_890_000_00);

        // Verify Card Transaction history
        let cust_txs = card_repo::list_card_transactions(&conn, cust.id).unwrap();
        assert_eq!(cust_txs.len(), 1);
        assert_eq!(cust_txs[0].journal_no, "CR-2026-0001");

        // 5. Perform Bank Reconciliation on Bank BCA
        let workspace =
            banking_repo::get_reconciliation_workspace(&conn, bank_bca, "2026-03-31").unwrap();
        assert_eq!(workspace.unreconciled_items.len(), 3);
        assert_eq!(workspace.last_reconciled_balance, 0);

        let all_line_ids: Vec<i64> = workspace.unreconciled_items.iter().map(|i| i.line_id).collect();

        // Out-of-balance statement must be rejected
        let bad_rec = banking_repo::commit_bank_reconciliation(
            &mut conn,
            CommitReconciliationRequest {
                account_id: bank_bca,
                statement_date: "2026-03-31".to_string(),
                statement_balance: 14_000_000_00,
                line_ids: all_line_ids.clone(),
            },
        );
        assert!(bad_rec.is_err(), "Out-of-balance reconciliation must be rejected");

        // Exact Rp 13.890.000,00 reconciliation succeeds
        let rec = banking_repo::commit_bank_reconciliation(
            &mut conn,
            CommitReconciliationRequest {
                account_id: bank_bca,
                statement_date: "2026-03-31".to_string(),
                statement_balance: 13_890_000_00,
                line_ids: all_line_ids,
            },
        )
        .expect("commit reconciliation");
        assert_eq!(rec.statement_balance, 13_890_000_00);

        // Reconciled transaction can no longer be voided
        assert!(journal_repo::void_journal_entry(&mut conn, cd.id).is_err());

        // Workspace now shows 0 unreconciled items and last_reconciled_balance = 13,890,000.00
        let post_ws =
            banking_repo::get_reconciliation_workspace(&conn, bank_bca, "2026-03-31").unwrap();
        assert_eq!(post_ws.unreconciled_items.len(), 0);
        assert_eq!(post_ws.last_reconciled_balance, 13_890_000_00);
        assert_eq!(post_ws.history.len(), 1);
    }

    #[test]
    fn moving_average_cost_across_multiple_purchases_at_different_prices() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let inv_acc = accounts.iter().find(|a| a.code == "1-1300").unwrap().id;
        let cogs_acc = accounts.iter().find(|a| a.code == "5-1100").unwrap().id;
        let sales_acc = accounts.iter().find(|a| a.code == "4-1100").unwrap().id;

        let supp = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Supplier".to_string(),
                name: "PT Distribusi Utama".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();

        let item = inventory_repo::create_item(
            &conn,
            CreateItemRequest {
                item_code: "BRG-001".to_string(),
                name: "Kopi Arabika 1Kg".to_string(),
                description: "Roasted beans".to_string(),
                unit: "Kg".to_string(),
                is_bought: true,
                is_sold: true,
                is_inventoried: true,
                cost_of_sales_account_id: Some(cogs_acc),
                income_account_id: Some(sales_acc),
                asset_account_id: Some(inv_acc),
                standard_buy_price: 50_000_00,
                standard_sell_price: 80_000_00,
                tax_code_buy_id: None,
                tax_code_sell_id: None,
                min_stock_level: 5.0,
                is_active: Some(true),
            },
        )
        .unwrap();

        // Purchase #1: 10 Kg @ Rp 50.000,00 = Rp 500.000,00
        purchases_repo::create_purchase(
            &mut conn,
            CreatePurchaseRequest {
                bill_no: None,
                card_id: supp.id,
                doc_type: "Bill".to_string(),
                layout: "Item".to_string(),
                date: "2026-04-01".to_string(),
                due_date: "2026-05-01".to_string(),
                memo: "Batch 1".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![PurchaseLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "Batch 1".to_string(),
                    quantity: 10.0,
                    unit_cost: 50_000_00,
                    discount_bps: 0,
                    tax_code_id: None,
                }],
            },
        )
        .unwrap();

        let after_p1 = inventory_repo::get_item_by_id(&conn, item.id).unwrap();
        assert!((after_p1.quantity_on_hand - 10.0).abs() < 1e-6);
        assert_eq!(after_p1.average_cost, 50_000_00);
        assert_eq!(after_p1.total_value, 500_000_00);

        // Purchase #2: 10 Kg @ Rp 70.000,00 = Rp 700.000,00
        // Combined: 20 Kg, Total Value Rp 1.200.000,00 -> Moving Avg = Rp 60.000,00
        purchases_repo::create_purchase(
            &mut conn,
            CreatePurchaseRequest {
                bill_no: None,
                card_id: supp.id,
                doc_type: "Bill".to_string(),
                layout: "Item".to_string(),
                date: "2026-04-05".to_string(),
                due_date: "2026-05-05".to_string(),
                memo: "Batch 2".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![PurchaseLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "Batch 2".to_string(),
                    quantity: 10.0,
                    unit_cost: 70_000_00,
                    discount_bps: 0,
                    tax_code_id: None,
                }],
            },
        )
        .unwrap();

        let after_p2 = inventory_repo::get_item_by_id(&conn, item.id).unwrap();
        assert!((after_p2.quantity_on_hand - 20.0).abs() < 1e-6);
        assert_eq!(after_p2.total_value, 1_200_000_00);
        assert_eq!(after_p2.average_cost, 60_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, inv_acc).unwrap().current_balance, 1_200_000_00);
    }

    #[test]
    fn end_to_end_perpetual_inventory_sales_purchases_and_payments() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let ar_acc = accounts.iter().find(|a| a.code == "1-1200").unwrap().id;
        let inv_acc = accounts.iter().find(|a| a.code == "1-1300").unwrap().id;
        let vat_paid_acc = accounts.iter().find(|a| a.code == "1-1400").unwrap().id;
        let ap_acc = accounts.iter().find(|a| a.code == "2-1100").unwrap().id;
        let vat_out_acc = accounts.iter().find(|a| a.code == "2-1200").unwrap().id;
        let sales_acc = accounts.iter().find(|a| a.code == "4-1100").unwrap().id;
        let cogs_acc = accounts.iter().find(|a| a.code == "5-1100").unwrap().id;
        let ppn_id = tax_code_repo::list_tax_codes(&conn)
            .unwrap()
            .into_iter()
            .find(|t| t.code == "PPN")
            .unwrap()
            .id;

        let cust = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Customer".to_string(),
                name: "CV Sinar Abadi".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();

        let supp = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Supplier".to_string(),
                name: "PT Grosir Nusantara".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();

        // 1. Create Item BRG-001
        let item = inventory_repo::create_item(
            &conn,
            CreateItemRequest {
                item_code: "BRG-001".to_string(),
                name: "USB-C Docking Hub".to_string(),
                description: "Aluminum 7-in-1 Hub".to_string(),
                unit: "Pcs".to_string(),
                is_bought: true,
                is_sold: true,
                is_inventoried: true,
                cost_of_sales_account_id: Some(cogs_acc),
                income_account_id: Some(sales_acc),
                asset_account_id: Some(inv_acc),
                standard_buy_price: 50_000_00,
                standard_sell_price: 80_000_00,
                tax_code_buy_id: Some(ppn_id),
                tax_code_sell_id: Some(ppn_id),
                min_stock_level: 3.0,
                is_active: Some(true),
            },
        )
        .unwrap();

        // 2. Sales Quote must NOT touch stock or ledger
        let quote = sales_repo::create_sale(
            &mut conn,
            CreateSaleRequest {
                invoice_no: None,
                card_id: cust.id,
                doc_type: "Quote".to_string(),
                layout: "Item".to_string(),
                date: "2026-04-02".to_string(),
                due_date: "2026-05-02".to_string(),
                memo: "Initial quotation".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![SaleLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "USB-C Docking Hub".to_string(),
                    quantity: 4.0,
                    unit_price: 80_000_00,
                    discount_bps: 0,
                    tax_code_id: Some(ppn_id),
                }],
            },
        )
        .unwrap();
        assert_eq!(quote.sale.doc_type, "Quote");
        assert!(quote.sale.journal_entry_id.is_none());
        assert_eq!(account_repo::get_account_by_id(&conn, ar_acc).unwrap().current_balance, 0);

        // 3. Purchase Bill: 10 pcs @ Rp 50.000 + PPN 11% = Rp 555.000 (Net 500k + Tax 55k)
        let bill = purchases_repo::create_purchase(
            &mut conn,
            CreatePurchaseRequest {
                bill_no: None,
                card_id: supp.id,
                doc_type: "Bill".to_string(),
                layout: "Item".to_string(),
                date: "2026-04-03".to_string(),
                due_date: "2026-05-03".to_string(),
                memo: "Stock replenishment".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![PurchaseLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "USB-C Docking Hub".to_string(),
                    quantity: 10.0,
                    unit_cost: 50_000_00,
                    discount_bps: 0,
                    tax_code_id: Some(ppn_id),
                }],
            },
        )
        .unwrap();
        assert_eq!(bill.purchase.bill_no, "BILL-2026-0001");
        assert_eq!(bill.purchase.subtotal, 500_000_00);
        assert_eq!(bill.purchase.tax_total, 55_000_00);
        assert_eq!(bill.purchase.total_amount, 555_000_00);

        // 4. Convert Quote -> Sales Invoice: 4 pcs @ Rp 80.000 + PPN 11% = Rp 355.200 (Net 320k + Tax 35.2k)
        let inv = sales_repo::convert_sale_to_invoice(&mut conn, quote.sale.id, false).unwrap();
        assert_eq!(inv.sale.invoice_no, "INV-2026-0001");
        assert_eq!(inv.sale.doc_type, "Invoice");
        assert_eq!(inv.sale.subtotal, 320_000_00);
        assert_eq!(inv.sale.tax_total, 35_200_00);
        assert_eq!(inv.sale.total_amount, 355_200_00);
        assert!(inv.sale.journal_entry_id.is_some());

        // Verify perpetual inventory & Chart of Accounts balances
        let item_after = inventory_repo::get_item_by_id(&conn, item.id).unwrap();
        assert!((item_after.quantity_on_hand - 6.0).abs() < 1e-6);
        assert_eq!(item_after.average_cost, 50_000_00);
        assert_eq!(item_after.total_value, 300_000_00);

        assert_eq!(account_repo::get_account_by_id(&conn, inv_acc).unwrap().current_balance, 300_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, cogs_acc).unwrap().current_balance, 200_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, sales_acc).unwrap().current_balance, 320_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, vat_paid_acc).unwrap().current_balance, 55_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, vat_out_acc).unwrap().current_balance, 35_200_00);
        assert_eq!(account_repo::get_account_by_id(&conn, ar_acc).unwrap().current_balance, 355_200_00);
        assert_eq!(account_repo::get_account_by_id(&conn, ap_acc).unwrap().current_balance, 555_000_00);

        // 5. Partial then full Receive Payment on INV-2026-0001
        let rcp1 = payment_repo::record_customer_payment(
            &mut conn,
            RecordPaymentRequest {
                payment_no: None,
                card_id: cust.id,
                bank_account_id: bank_bca,
                date: "2026-04-10".to_string(),
                memo: "Partial receipt".to_string(),
                allocations: vec![PaymentAllocationInput {
                    target_id: inv.sale.id,
                    amount_applied: 200_000_00,
                }],
            },
        )
        .unwrap();
        assert_eq!(rcp1.payment_no, "RCP-2026-0001");
        let inv_partial = sales_repo::get_sale_detail(&conn, inv.sale.id).unwrap();
        assert_eq!(inv_partial.sale.status, "Open");
        assert_eq!(inv_partial.sale.amount_paid, 200_000_00);

        payment_repo::record_customer_payment(
            &mut conn,
            RecordPaymentRequest {
                payment_no: None,
                card_id: cust.id,
                bank_account_id: bank_bca,
                date: "2026-04-12".to_string(),
                memo: "Final settlement".to_string(),
                allocations: vec![PaymentAllocationInput {
                    target_id: inv.sale.id,
                    amount_applied: 155_200_00,
                }],
            },
        )
        .unwrap();
        let inv_paid = sales_repo::get_sale_detail(&conn, inv.sale.id).unwrap();
        assert_eq!(inv_paid.sale.status, "Paid");
        assert_eq!(account_repo::get_account_by_id(&conn, ar_acc).unwrap().current_balance, 0);
        assert_eq!(account_repo::get_account_by_id(&conn, bank_bca).unwrap().current_balance, 355_200_00);

        // 6. Full Pay Bill on BILL-2026-0001
        let pay1 = payment_repo::record_supplier_payment(
            &mut conn,
            RecordPaymentRequest {
                payment_no: None,
                card_id: supp.id,
                bank_account_id: bank_bca,
                date: "2026-04-15".to_string(),
                memo: "Pay supplier bill".to_string(),
                allocations: vec![PaymentAllocationInput {
                    target_id: bill.purchase.id,
                    amount_applied: 555_000_00,
                }],
            },
        )
        .unwrap();
        assert_eq!(pay1.payment_no, "PAY-2026-0001");
        let bill_paid = purchases_repo::get_purchase_detail(&conn, bill.purchase.id).unwrap();
        assert_eq!(bill_paid.purchase.status, "Paid");
        assert_eq!(account_repo::get_account_by_id(&conn, ap_acc).unwrap().current_balance, 0);

        // 7. Stock Opname shrinkage adjustment (-1 pc -> 5 pcs remaining, Inventory Asset drops by Rp 50.000)
        inventory_repo::adjust_inventory(
            &mut conn,
            AdjustInventoryRequest {
                date: "2026-04-30".to_string(),
                reference_no: "OPN-04".to_string(),
                memo: "Monthly count shrinkage".to_string(),
                movement_type: "StockOpname".to_string(),
                lines: vec![InventoryAdjustmentLineInput {
                    item_id: item.id,
                    quantity_change: -1.0,
                    unit_cost: None,
                    contra_account_id: cogs_acc,
                    line_memo: "1 damaged unit".to_string(),
                }],
            },
        )
        .unwrap();

        let item_final = inventory_repo::get_item_by_id(&conn, item.id).unwrap();
        assert!((item_final.quantity_on_hand - 5.0).abs() < 1e-6);
        assert_eq!(item_final.total_value, 250_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, inv_acc).unwrap().current_balance, 250_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, cogs_acc).unwrap().current_balance, 250_000_00);

        let movements = inventory_repo::list_item_movements(&conn, item.id).unwrap();
        assert_eq!(movements.len(), 3); // Purchase, Sale, StockOpname
    }

    #[test]
    fn reporting_engine_pnl_balance_sheet_cash_flow_auditor_and_xlsx_export() {
        let dir = tempdir().expect("tempdir");
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let inv_acc = accounts.iter().find(|a| a.code == "1-1300").unwrap().id;
        let capital = accounts.iter().find(|a| a.code == "3-1100").unwrap().id;
        let sales_acc = accounts.iter().find(|a| a.code == "4-1100").unwrap().id;
        let cogs_acc = accounts.iter().find(|a| a.code == "5-1100").unwrap().id;
        let rent_exp = accounts.iter().find(|a| a.code == "6-1200").unwrap().id;
        let ppn_id = tax_code_repo::list_tax_codes(&conn)
            .unwrap()
            .into_iter()
            .find(|t| t.code == "PPN")
            .unwrap()
            .id;

        // Seed balanced opening capital: Bank BCA Rp 50.000.000,00 = Capital Rp 50.000.000,00
        account_repo::save_opening_balances(
            &mut conn,
            vec![
                OpeningBalanceItem { account_id: bank_bca, opening_balance: 50_000_000_00 },
                OpeningBalanceItem { account_id: capital, opening_balance: 50_000_000_00 },
            ],
        )
        .unwrap();

        let cust = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Customer".to_string(),
                name: "PT Pelanggan Prima".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();
        let supp = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Supplier".to_string(),
                name: "PT Pemasok Jaya".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();

        let item = inventory_repo::create_item(
            &conn,
            CreateItemRequest {
                item_code: "BRG-100".to_string(),
                name: "Monitor 27-inch".to_string(),
                description: "IPS 4K".to_string(),
                unit: "Unit".to_string(),
                is_bought: true,
                is_sold: true,
                is_inventoried: true,
                cost_of_sales_account_id: Some(cogs_acc),
                income_account_id: Some(sales_acc),
                asset_account_id: Some(inv_acc),
                standard_buy_price: 2_000_000_00,
                standard_sell_price: 3_500_000_00,
                tax_code_buy_id: Some(ppn_id),
                tax_code_sell_id: Some(ppn_id),
                min_stock_level: 2.0,
                is_active: Some(true),
            },
        )
        .unwrap();

        // Purchase 5 units @ Rp 2.000.000 + PPN 11% = Rp 11.100.000
        purchases_repo::create_purchase(
            &mut conn,
            CreatePurchaseRequest {
                bill_no: None,
                card_id: supp.id,
                doc_type: "Bill".to_string(),
                layout: "Item".to_string(),
                date: "2026-02-01".to_string(),
                due_date: "2026-03-03".to_string(),
                memo: "Initial monitor purchase".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![PurchaseLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "Monitor 27-inch".to_string(),
                    quantity: 5.0,
                    unit_cost: 2_000_000_00,
                    discount_bps: 0,
                    tax_code_id: Some(ppn_id),
                }],
            },
        )
        .unwrap();

        // Sell 3 units @ Rp 3.500.000 + PPN 11% = Rp 11.655.000 (Net 10.5M, COGS 6M)
        sales_repo::create_sale(
            &mut conn,
            CreateSaleRequest {
                invoice_no: None,
                card_id: cust.id,
                doc_type: "Invoice".to_string(),
                layout: "Item".to_string(),
                date: "2026-02-10".to_string(),
                due_date: "2026-03-12".to_string(),
                memo: "Corporate monitor sale".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![SaleLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "Monitor 27-inch".to_string(),
                    quantity: 3.0,
                    unit_price: 3_500_000_00,
                    discount_bps: 0,
                    tax_code_id: Some(ppn_id),
                }],
            },
        )
        .unwrap();

        // Spend Rp 1.500.000 on Office Rent from Bank BCA
        banking_repo::record_spend_money(
            &mut conn,
            SpendMoneyRequest {
                pay_from_account_id: bank_bca,
                card_id: None,
                date: "2026-02-15".to_string(),
                journal_no: None,
                reference_no: "RENT-FEB".to_string(),
                memo: "February office rent".to_string(),
                tax_inclusive: false,
                lines: vec![BankingAllocationLine {
                    account_id: rent_exp,
                    amount: 1_500_000_00,
                    tax_code_id: None,
                    line_memo: "Office rent".to_string(),
                }],
            },
        )
        .unwrap();

        // 1. Profit & Loss: Revenue 10.5M - COGS 6M = Gross Profit 4.5M - Rent 1.5M = Net Profit 3.0M
        let pnl = report_engine::generate_profit_and_loss(&conn, "2026-01-01", "2026-03-31").unwrap();
        assert_eq!(pnl.total_income, 10_500_000_00);
        assert_eq!(pnl.total_cogs, 6_000_000_00);
        assert_eq!(pnl.gross_profit, 4_500_000_00);
        assert_eq!(pnl.total_expense, 1_500_000_00);
        assert_eq!(pnl.net_profit, 3_000_000_00);

        // 2. Balance Sheet: Current Year Earnings MUST match P&L Net Profit & Assets == Liabilities + Equity
        let bs = report_engine::generate_balance_sheet(&conn, "2026-03-31").unwrap();
        assert_eq!(bs.current_year_earnings, pnl.net_profit);
        assert!(bs.is_balanced, "Balance Sheet must satisfy Assets == Liabilities + Equity");
        assert_eq!(bs.total_assets, bs.total_liabilities_and_equity);

        // 3. Trial Balance equilibrium
        let tb = report_engine::generate_trial_balance(&conn, "2026-01-01", "2026-03-31").unwrap();
        assert!(tb.is_balanced);
        assert_eq!(tb.total_ending_debit, tb.total_ending_credit);

        // 4. Cash Flow matches Bank BCA ending balance (50M - 1.5M = 48.5M)
        let cf = report_engine::generate_cash_flow(&conn, "2026-01-01", "2026-03-31").unwrap();
        assert_eq!(cf.opening_cash_balance, 50_000_000_00);
        assert_eq!(cf.ending_cash_balance, 48_500_000_00);

        // 5. AR/AP Aging as of 2026-03-31 (both overdue in 1-30 Days bucket)
        let ar = report_engine::generate_ar_aging(&conn, "2026-03-31").unwrap();
        assert_eq!(ar.grand_total, 11_655_000_00);
        assert_eq!(ar.total_1_30, 11_655_000_00);
        let ap = report_engine::generate_ap_aging(&conn, "2026-03-31").unwrap();
        assert_eq!(ap.grand_total, 11_100_000_00);
        assert_eq!(ap.total_1_30, 11_100_000_00);

        // 6. Company Data Auditor: ALL 6 checks must Pass!
        let audit = report_engine::run_company_data_auditor(&conn, "2026-03-31").unwrap();
        assert_eq!(audit.error_count, 0);
        assert_eq!(audit.warning_count, 0);
        assert_eq!(audit.pass_count, 6);
        assert_eq!(audit.overall_status, "Pass");

        // 7. Find Transactions by exact amount & To Do List overdue + low stock
        let found = report_engine::find_transactions(
            &conn,
            FindTransactionsQuery {
                exact_amount: Some(1_500_000_00),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(found.len(), 1);

        let todo = report_engine::get_todo_list(&conn, "2026-03-31").unwrap();
        assert_eq!(todo.overdue_invoices.len(), 1);
        assert_eq!(todo.overdue_bills.len(), 1);
        assert_eq!(todo.low_stock_items.len(), 1); // 2 units remaining <= min_stock_level 2.0

        // 8. Export Balance Sheet to real .xlsx file and verify file created & non-empty
        let xlsx_path = dir.path().join("VeloLedger_BalanceSheet.xlsx");
        let saved = report_export::export_report_file(ExportReportRequest {
            file_path: xlsx_path.to_string_lossy().to_string(),
            format: "xlsx".to_string(),
            company_name: "PT Nusantara Maju Bersama".to_string(),
            npwp: "01.234.567.8-012.000".to_string(),
            report_title: "Balance Sheet (Neraca)".to_string(),
            period_label: "As of 2026-03-31".to_string(),
            currency_code: "IDR".to_string(),
            headers: vec!["Code".to_string(), "Account".to_string(), "Balance".to_string()],
            rows: vec![
                ExportRow {
                    cells: vec![
                        ExportCell { text: Some("ASSETS".to_string()), money_minor: None, number: None },
                        ExportCell { text: Some("".to_string()), money_minor: None, number: None },
                        ExportCell { text: Some("".to_string()), money_minor: None, number: None },
                    ],
                    is_bold: true,
                    is_section: true,
                },
                ExportRow {
                    cells: vec![
                        ExportCell { text: Some("TOTAL".to_string()), money_minor: None, number: None },
                        ExportCell { text: Some("Total Assets".to_string()), money_minor: None, number: None },
                        ExportCell { text: None, money_minor: Some(bs.total_assets), number: None },
                    ],
                    is_bold: true,
                    is_section: false,
                },
            ],
        })
        .expect("export xlsx");
        assert!(std::path::Path::new(&saved).exists());
        assert!(std::fs::metadata(&saved).unwrap().len() > 1000);
    }

    #[test]
    fn argon2_auth_rbac_permissions_and_audit_trail() {
        use crate::models::{AuditLogQuery, ChangePasswordRequest, CreateUserRequest, LoginRequest};
        use crate::repositories::security_repo;
        use crate::security::{
            ensure_default_admin, log_audit, require_permission, Permission, SessionState,
            DEFAULT_ADMIN_PASSWORD, DEFAULT_ADMIN_USERNAME,
        };

        let db = Database::open_in_memory().expect("in-memory db");
        let conn = db.lock().expect("lock");
        ensure_default_admin(&conn).expect("seed default admin");

        // 1. Default admin authenticates and flags must_change_password
        let admin = security_repo::authenticate_user(
            &conn,
            LoginRequest {
                username: DEFAULT_ADMIN_USERNAME.to_string(),
                password: DEFAULT_ADMIN_PASSWORD.to_string(),
            },
        )
        .expect("admin login");
        assert_eq!(admin.role, "Admin");
        assert!(admin.must_change_password);

        // Wrong password rejected
        assert!(security_repo::authenticate_user(
            &conn,
            LoginRequest {
                username: "admin".to_string(),
                password: "wrong".to_string(),
            },
        )
        .is_err());

        // Change password clears must_change_password
        let updated_admin = security_repo::change_own_password(
            &conn,
            admin.id,
            ChangePasswordRequest {
                current_password: DEFAULT_ADMIN_PASSWORD.to_string(),
                new_password: "NewSecurePassword2026!".to_string(),
            },
        )
        .expect("change password");
        assert!(!updated_admin.must_change_password);

        // 2. Create Accountant, Cashier, Viewer and verify RBAC matrix
        let accountant = security_repo::create_user(
            &conn,
            CreateUserRequest {
                username: "budi_acc".to_string(),
                full_name: "Budi Santoso".to_string(),
                password: "password123".to_string(),
                role: "Accountant".to_string(),
                is_active: Some(true),
            },
        )
        .expect("create accountant");
        let cashier = security_repo::create_user(
            &conn,
            CreateUserRequest {
                username: "siti_pos".to_string(),
                full_name: "Siti Rahma".to_string(),
                password: "password123".to_string(),
                role: "Cashier".to_string(),
                is_active: Some(true),
            },
        )
        .expect("create cashier");
        let viewer = security_repo::create_user(
            &conn,
            CreateUserRequest {
                username: "andi_view".to_string(),
                full_name: "Andi Auditor".to_string(),
                password: "password123".to_string(),
                role: "Viewer".to_string(),
                is_active: Some(true),
            },
        )
        .expect("create viewer");

        let session = SessionState::new();
        assert!(require_permission(&session, Permission::ReadBasic).is_err());

        session.set_user(Some(updated_admin.clone())).unwrap();
        assert!(require_permission(&session, Permission::AdminOnly).is_ok());

        session.set_user(Some(accountant)).unwrap();
        assert!(require_permission(&session, Permission::ManageAccounting).is_ok());
        assert!(require_permission(&session, Permission::ViewFinancialReports).is_ok());
        assert!(require_permission(&session, Permission::AdminOnly).is_err());

        session.set_user(Some(cashier)).unwrap();
        assert!(require_permission(&session, Permission::OperateSalesPurchases).is_ok());
        assert!(require_permission(&session, Permission::ManageAccounting).is_err());
        assert!(require_permission(&session, Permission::ViewFinancialReports).is_err());

        session.set_user(Some(viewer)).unwrap();
        assert!(require_permission(&session, Permission::ViewFinancialReports).is_ok());
        assert!(require_permission(&session, Permission::OperateSalesPurchases).is_err());

        // 3. Audit trail logging & query
        log_audit(
            &conn,
            Some(updated_admin.id),
            "CREATE_USER",
            "User",
            "budi_acc",
            serde_json::json!({ "role": "Accountant" }),
        )
        .expect("log audit");
        let logs = security_repo::list_audit_logs(
            &conn,
            AuditLogQuery {
                search: Some("budi_acc".to_string()),
                action: Some("CREATE_USER".to_string()),
                user_id: None,
                limit: Some(50),
            },
        )
        .expect("list logs");
        assert_eq!(logs.len(), 1);
        assert_eq!(logs[0].username.as_deref(), Some("admin"));
    }

    #[test]
    fn fiscal_period_lock_and_year_end_closing_zero_pnl_and_advance_year() {
        use crate::models::{CloseFiscalYearRequest, SetLockDateRequest};
        use crate::repositories::fiscal_repo;

        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let retained = accounts.iter().find(|a| a.code == "3-8000").unwrap().id;
        let sales_rev = accounts.iter().find(|a| a.code == "4-1200").unwrap().id;
        let rent_exp = accounts.iter().find(|a| a.code == "6-1200").unwrap().id;

        // Post FY 2026 Revenue Rp 12.000.000 and Rent Expense Rp 4.500.000 -> Net Profit Rp 7.500.000
        let rev_entry = banking_repo::record_receive_money(
            &mut conn,
            ReceiveMoneyRequest {
                deposit_to_account_id: bank_bca,
                card_id: None,
                date: "2026-06-15".to_string(),
                journal_no: None,
                reference_no: "REV-01".to_string(),
                memo: "Consulting revenue".to_string(),
                tax_inclusive: false,
                lines: vec![BankingAllocationLine {
                    account_id: sales_rev,
                    amount: 12_000_000_00,
                    tax_code_id: None,
                    line_memo: "Consulting".to_string(),
                }],
            },
        )
        .expect("receive rev");

        banking_repo::record_spend_money(
            &mut conn,
            SpendMoneyRequest {
                pay_from_account_id: bank_bca,
                card_id: None,
                date: "2026-09-10".to_string(),
                journal_no: None,
                reference_no: "RENT-01".to_string(),
                memo: "Office rent".to_string(),
                tax_inclusive: false,
                lines: vec![BankingAllocationLine {
                    account_id: rent_exp,
                    amount: 4_500_000_00,
                    tax_code_id: None,
                    line_memo: "Rent".to_string(),
                }],
            },
        )
        .expect("spend rent");

        // Lock through 2026-06-30 -> blocks voiding rev_entry (2026-06-15) and posting on 2026-06-30
        fiscal_repo::set_lock_date(
            &conn,
            None,
            SetLockDateRequest {
                lock_date: "2026-06-30".to_string(),
                notes: Some("H1 2026 lock".to_string()),
            },
        )
        .expect("set H1 lock");

        assert!(
            void_journal(&mut conn, rev_entry.id).is_err(),
            "Voiding locked-period journal must be blocked"
        );
        assert!(
            post_journal(
                &mut conn,
                PostJournalPayload {
                    journal_no: None,
                    number_prefix: "GJ".to_string(),
                    date: "2026-06-30".to_string(),
                    reference_no: "BACKDATE".to_string(),
                    memo: "Backdated attempt".to_string(),
                    source_module: "General".to_string(),
                    card_id: None,
                    lines: vec![
                        PostingLine { account_id: bank_bca, debit: 100_00, credit: 0, tax_code_id: None, line_memo: "".to_string() },
                        PostingLine { account_id: sales_rev, debit: 0, credit: 100_00, tax_code_id: None, line_memo: "".to_string() },
                    ],
                },
            )
            .is_err(),
            "Posting on lock_date must be rejected"
        );

        // Preview & Execute Year-End Closing as of 2026-12-31
        let preview = fiscal_repo::preview_year_end_closing(&conn, Some("2026-12-31".to_string()))
            .expect("preview year end");
        assert_eq!(preview.net_profit, 7_500_000_00);
        assert_eq!(preview.accounts_to_close_count, 2);

        let closed = fiscal_repo::close_fiscal_year(
            &mut conn,
            None,
            CloseFiscalYearRequest {
                closing_date: "2026-12-31".to_string(),
                memo: Some("FY 2026 Year-End Closing".to_string()),
            },
        )
        .expect("close fiscal year");

        assert_eq!(closed.closing_journal_no, "CL-2026-0001");
        assert_eq!(closed.net_profit_transferred, 7_500_000_00);
        assert_eq!(closed.new_fiscal_year, 2027);
        assert_eq!(closed.closed_accounts_count, 2);

        // Verify P&L accounts are now 0, Retained Earnings = 7,500,000.00, Balance Sheet balances, fiscal_year = 2027
        assert_eq!(account_repo::get_account_by_id(&conn, sales_rev).unwrap().current_balance, 0);
        assert_eq!(account_repo::get_account_by_id(&conn, rent_exp).unwrap().current_balance, 0);
        assert_eq!(account_repo::get_account_by_id(&conn, retained).unwrap().current_balance, 7_500_000_00);

        let comp = company_repo::get_active_company(&conn).unwrap().unwrap();
        assert_eq!(comp.fiscal_year, 2027);

        let bs = report_engine::generate_balance_sheet(&conn, "2026-12-31").unwrap();
        assert!(bs.is_balanced);
        assert_eq!(bs.total_assets, 7_500_000_00);
        assert_eq!(bs.total_liabilities_and_equity, 7_500_000_00);

        // Posting in 2026 is now blocked, while posting in 2027 succeeds!
        let jan2027 = post_journal(
            &mut conn,
            PostJournalPayload {
                journal_no: None,
                number_prefix: "GJ".to_string(),
                date: "2027-01-05".to_string(),
                reference_no: "FY27-01".to_string(),
                memo: "First entry of 2027".to_string(),
                source_module: "General".to_string(),
                card_id: None,
                lines: vec![
                    PostingLine { account_id: bank_bca, debit: 500_000_00, credit: 0, tax_code_id: None, line_memo: "".to_string() },
                    PostingLine { account_id: sales_rev, debit: 0, credit: 500_000_00, tax_code_id: None, line_memo: "".to_string() },
                ],
            },
        );
        assert!(jan2027.is_ok(), "Posting in new fiscal year 2027 must succeed");
    }

    #[test]
    fn multi_currency_invoice_converts_exact_integer_base_currency() {
        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let ar_acc = accounts.iter().find(|a| a.code == "1-1200").unwrap().id;
        let service_rev = accounts.iter().find(|a| a.code == "4-1200").unwrap().id;

        let cust = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Customer".to_string(),
                name: "Global SaaS Corp (US)".to_string(),
                phone: "".to_string(),
                email: "ap@globalsass.com".to_string(),
                address: "San Francisco".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();

        // $1,000.00 USD (100_000 cents) @ Rp 16.000,0000 / USD (160_000_000) => Rp 16.000.000,00 (1_600_000_000)
        let sale = sales_repo::create_sale(
            &mut conn,
            CreateSaleRequest {
                invoice_no: None,
                card_id: cust.id,
                doc_type: "Invoice".to_string(),
                layout: "Service".to_string(),
                date: "2026-05-01".to_string(),
                due_date: "2026-05-31".to_string(),
                memo: "USD Advisory Retainer".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: Some("USD".to_string()),
                exchange_rate_to_base: Some(160_000_000),
                lines: vec![SaleLineInput {
                    item_id: None,
                    account_id: Some(service_rev),
                    description: "Monthly retainer USD".to_string(),
                    quantity: 1.0,
                    unit_price: 100_000, // $1,000.00 in USD cents
                    discount_bps: 0,
                    tax_code_id: None,
                }],
            },
        )
        .expect("create USD invoice");

        assert_eq!(sale.sale.currency_code, "USD");
        assert_eq!(sale.sale.exchange_rate_to_base, 160_000_000);
        assert_eq!(sale.sale.foreign_total_amount, 100_000);
        assert_eq!(sale.sale.total_amount, 16_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, ar_acc).unwrap().current_balance, 16_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, service_rev).unwrap().current_balance, 16_000_000_00);
    }

    #[test]
    fn online_backup_and_restore_roundtrip_with_validation_and_safety_snapshot() {
        let dir = tempdir().expect("tempdir");
        let db_path = dir.path().join("veloledger_live.sqlite");
        let backup_path = dir.path().join("VeloLedger_Backup_2026.vlb");
        let bad_file = dir.path().join("not_a_db.vlb");
        std::fs::write(&bad_file, b"corrupted payload").unwrap();

        let db = Database::open_at(&db_path).expect("open db");
        {
            let mut conn = db.lock().unwrap();
            company_repo::create_company(&mut conn, sample_company_request()).expect("seed");
        }

        // 1. Online Backup creates valid non-empty .vlb file
        let bytes = db.backup_to_path(&backup_path).expect("backup");
        assert!(bytes > 4096);
        assert!(backup_path.exists());

        // 2. Reject invalid backup file on restore
        assert!(
            db.restore_from_path(&bad_file).is_err(),
            "Corrupt/non-SQLite file must be rejected before restore"
        );

        // 3. Mutate live DB (add a customer card), then restore from snapshot -> card disappears, safety backup created
        {
            let conn = db.lock().unwrap();
            card_repo::create_card(
                &conn,
                CreateCardRequest {
                    card_code: "CUST-999".to_string(),
                    card_type: "Customer".to_string(),
                    name: "Temporary After-Backup Card".to_string(),
                    phone: "".to_string(),
                    email: "".to_string(),
                    address: "".to_string(),
                    npwp: "".to_string(),
                    credit_limit: 0,
                    payment_terms_days: 30,
                    is_active: Some(true),
                },
            )
            .unwrap();
            assert_eq!(card_repo::list_cards(&conn).unwrap().len(), 1);
        }

        let safety_path = db
            .restore_from_path(&backup_path)
            .expect("restore backup")
            .expect("safety snapshot created");
        assert!(std::path::Path::new(&safety_path).exists());

        {
            let conn = db.lock().unwrap();
            assert_eq!(
                card_repo::list_cards(&conn).unwrap().len(),
                0,
                "Restored snapshot must revert post-backup mutations"
            );
            assert!(company_repo::get_active_company(&conn).unwrap().is_some());
        }
    }

    #[test]
    fn void_guards_block_paid_invoices_reverse_payments_and_sync_inventory_and_path_safety() {
        use crate::db::validate_safe_file_path;
        use std::path::Path;

        // 1. Path traversal guard must block '..'
        assert!(validate_safe_file_path(Path::new("../outside.vlb")).is_err());
        assert!(validate_safe_file_path(Path::new("C:/safe/../../etc/passwd")).is_err());
        assert!(validate_safe_file_path(Path::new("")).is_err());
        assert!(validate_safe_file_path(Path::new("D:/Backups/veloledger.vlb")).is_ok());

        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let inv_acc = accounts.iter().find(|a| a.code == "1-1300").unwrap().id;
        let sales_acc = accounts.iter().find(|a| a.code == "4-1100").unwrap().id;
        let cogs_acc = accounts.iter().find(|a| a.code == "5-1100").unwrap().id;

        let cust = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Customer".to_string(),
                name: "PT Void Guard Test".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();
        let supp = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "".to_string(),
                card_type: "Supplier".to_string(),
                name: "PT Supplier Guard".to_string(),
                phone: "".to_string(),
                email: "".to_string(),
                address: "".to_string(),
                npwp: "".to_string(),
                credit_limit: 0,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .unwrap();

        let item = inventory_repo::create_item(
            &conn,
            CreateItemRequest {
                item_code: "GRD-001".to_string(),
                name: "Server SSD 2TB".to_string(),
                description: "NVMe Enterprise".to_string(),
                unit: "Unit".to_string(),
                is_bought: true,
                is_sold: true,
                is_inventoried: true,
                cost_of_sales_account_id: Some(cogs_acc),
                income_account_id: Some(sales_acc),
                asset_account_id: Some(inv_acc),
                standard_buy_price: 1_000_000_00,
                standard_sell_price: 1_500_000_00,
                tax_code_buy_id: None,
                tax_code_sell_id: None,
                min_stock_level: 1.0,
                is_active: Some(true),
            },
        )
        .unwrap();

        // Buy 5 units @ Rp 1.000.000
        let bill = purchases_repo::create_purchase(
            &mut conn,
            CreatePurchaseRequest {
                bill_no: None,
                card_id: supp.id,
                doc_type: "Bill".to_string(),
                layout: "Item".to_string(),
                date: "2026-03-01".to_string(),
                due_date: "2026-03-31".to_string(),
                memo: "Stock in".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![PurchaseLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "Server SSD 2TB".to_string(),
                    quantity: 5.0,
                    unit_cost: 1_000_000_00,
                    discount_bps: 0,
                    tax_code_id: None,
                }],
            },
        )
        .unwrap();

        // Sell 2 units @ Rp 1.500.000 = Rp 3.000.000
        let inv = sales_repo::create_sale(
            &mut conn,
            CreateSaleRequest {
                invoice_no: None,
                card_id: cust.id,
                doc_type: "Invoice".to_string(),
                layout: "Item".to_string(),
                date: "2026-03-05".to_string(),
                due_date: "2026-04-04".to_string(),
                memo: "Sale 2 SSDs".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: None,
                exchange_rate_to_base: None,
                lines: vec![SaleLineInput {
                    item_id: Some(item.id),
                    account_id: None,
                    description: "Server SSD 2TB".to_string(),
                    quantity: 2.0,
                    unit_price: 1_500_000_00,
                    discount_bps: 0,
                    tax_code_id: None,
                }],
            },
        )
        .unwrap();

        // Receive partial payment Rp 1.000.000
        let rcp = payment_repo::record_customer_payment(
            &mut conn,
            RecordPaymentRequest {
                payment_no: None,
                card_id: cust.id,
                bank_account_id: bank_bca,
                date: "2026-03-08".to_string(),
                memo: "Partial payment".to_string(),
                allocations: vec![PaymentAllocationInput {
                    target_id: inv.sale.id,
                    amount_applied: 1_000_000_00,
                }],
            },
        )
        .unwrap();

        // 2. Attempting to void a paid Sales Invoice MUST be blocked
        assert!(
            void_journal(&mut conn, inv.sale.journal_entry_id.unwrap()).is_err(),
            "Voiding an invoice with active payment allocations must be rejected"
        );

        // 3. Attempting to void the Purchase Bill whose stock was already sold (only 3 left, bill added 5) MUST be blocked
        assert!(
            void_journal(&mut conn, bill.purchase.journal_entry_id.unwrap()).is_err(),
            "Voiding a purchase bill after its stock was consumed must be rejected"
        );

        // 4. Voiding the Payment Receipt rolls back sales.amount_paid -> 0 and reopens invoice
        void_journal(&mut conn, rcp.journal_entry_id.unwrap()).expect("void receipt");
        let reopened = sales_repo::get_sale_detail(&conn, inv.sale.id).unwrap();
        assert_eq!(reopened.sale.amount_paid, 0);
        assert_eq!(reopened.sale.status, "Open");

        // 5. Now voiding the reopened Sales Invoice succeeds, marks Void, and restores stock 3 -> 5!
        void_journal(&mut conn, inv.sale.journal_entry_id.unwrap()).expect("void invoice");
        let voided_inv = sales_repo::get_sale_detail(&conn, inv.sale.id).unwrap();
        assert_eq!(voided_inv.sale.status, "Void");

        let restored_item = inventory_repo::get_item_by_id(&conn, item.id).unwrap();
        assert!((restored_item.quantity_on_hand - 5.0).abs() < 1e-6);
        assert_eq!(restored_item.total_value, 5_000_000_00);
        assert_eq!(account_repo::get_account_by_id(&conn, inv_acc).unwrap().current_balance, 5_000_000_00);

        // 6. Company Data Auditor passes 6/6 with zero errors after void sequence
        let audit = report_engine::run_company_data_auditor(&conn, "2026-03-31").unwrap();
        assert_eq!(audit.error_count, 0);
        assert_eq!(audit.pass_count, 6);
    }

    #[test]
    fn full_cycle_stress_test_over_120_mixed_transactions_auditor_and_year_end_close() {
        use crate::models::CloseFiscalYearRequest;
        use crate::repositories::fiscal_repo;

        let db = Database::open_in_memory().expect("in-memory db");
        let mut conn = db.lock().expect("lock");
        company_repo::create_company(&mut conn, sample_company_request()).expect("seed company");

        let accounts = account_repo::list_accounts(&conn).unwrap();
        let bank_bca = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let bank_mandiri = accounts.iter().find(|a| a.code == "1-1130").unwrap().id;
        let inv_acc = accounts.iter().find(|a| a.code == "1-1300").unwrap().id;
        let capital = accounts.iter().find(|a| a.code == "3-1100").unwrap().id;
        let retained = accounts.iter().find(|a| a.code == "3-8000").unwrap().id;
        let sales_goods = accounts.iter().find(|a| a.code == "4-1100").unwrap().id;
        let sales_svc = accounts.iter().find(|a| a.code == "4-1200").unwrap().id;
        let cogs_acc = accounts.iter().find(|a| a.code == "5-1100").unwrap().id;
        let salary_exp = accounts.iter().find(|a| a.code == "6-1100").unwrap().id;
        let rent_exp = accounts.iter().find(|a| a.code == "6-1200").unwrap().id;
        let util_exp = accounts.iter().find(|a| a.code == "6-1300").unwrap().id;
        let other_inc = accounts.iter().find(|a| a.code == "8-1100").unwrap().id;
        let ppn_id = tax_code_repo::list_tax_codes(&conn)
            .unwrap()
            .into_iter()
            .find(|t| t.code == "PPN")
            .unwrap()
            .id;

        // 1. Balanced Opening Balances: Rp 300.000.000,00 Cash = Rp 300.000.000,00 Paid-in Capital
        account_repo::save_opening_balances(
            &mut conn,
            vec![
                OpeningBalanceItem { account_id: bank_bca, opening_balance: 250_000_000_00 },
                OpeningBalanceItem { account_id: bank_mandiri, opening_balance: 50_000_000_00 },
                OpeningBalanceItem { account_id: capital, opening_balance: 300_000_000_00 },
            ],
        )
        .expect("opening balances");

        // 2. Create 4 Customers, 3 Suppliers, and 4 Inventoried Items
        let mut customers = Vec::new();
        for i in 1..=4 {
            customers.push(
                card_repo::create_card(
                    &conn,
                    CreateCardRequest {
                        card_code: "".to_string(),
                        card_type: "Customer".to_string(),
                        name: format!("PT Pelanggan Stress #{}", i),
                        phone: "".to_string(),
                        email: format!("ap{}@customer.id", i),
                        address: "Jakarta".to_string(),
                        npwp: "".to_string(),
                        credit_limit: 500_000_000_00,
                        payment_terms_days: 30,
                        is_active: Some(true),
                    },
                )
                .unwrap(),
            );
        }
        let mut suppliers = Vec::new();
        for i in 1..=3 {
            suppliers.push(
                card_repo::create_card(
                    &conn,
                    CreateCardRequest {
                        card_code: "".to_string(),
                        card_type: "Supplier".to_string(),
                        name: format!("PT Pemasok Stress #{}", i),
                        phone: "".to_string(),
                        email: format!("billing{}@supplier.id", i),
                        address: "Surabaya".to_string(),
                        npwp: "".to_string(),
                        credit_limit: 0,
                        payment_terms_days: 30,
                        is_active: Some(true),
                    },
                )
                .unwrap(),
            );
        }
        let mut items = Vec::new();
        for i in 1..=4 {
            items.push(
                inventory_repo::create_item(
                    &conn,
                    CreateItemRequest {
                        item_code: format!("SKU-{:03}", i),
                        name: format!("Hardware Unit {}", i),
                        description: "Stress test SKU".to_string(),
                        unit: "Unit".to_string(),
                        is_bought: true,
                        is_sold: true,
                        is_inventoried: true,
                        cost_of_sales_account_id: Some(cogs_acc),
                        income_account_id: Some(sales_goods),
                        asset_account_id: Some(inv_acc),
                        standard_buy_price: (500_000_00 * i as i64),
                        standard_sell_price: (850_000_00 * i as i64),
                        tax_code_buy_id: Some(ppn_id),
                        tax_code_sell_id: Some(ppn_id),
                        min_stock_level: 2.0,
                        is_active: Some(true),
                    },
                )
                .unwrap(),
            );
        }

        let mut posted_tx_count: usize = 0;
        let mut open_bills = Vec::new();
        let mut open_invoices = Vec::new();

        // 3. 20 Purchase Bills across the year at varying prices (exercises Moving Average Cost)
        for i in 0..20 {
            let month = (i % 10) + 1;
            let day = (i % 20) + 1;
            let date = format!("2026-{:02}-{:02}", month, day);
            let due = format!("2026-{:02}-{:02}", (month % 12) + 1, day);
            let item = &items[i % items.len()];
            let supp = &suppliers[i % suppliers.len()];
            let unit_cost = item.standard_buy_price + ((i as i64 % 5) * 25_000_00);
            let bill = purchases_repo::create_purchase(
                &mut conn,
                CreatePurchaseRequest {
                    bill_no: None,
                    card_id: supp.id,
                    doc_type: "Bill".to_string(),
                    layout: "Item".to_string(),
                    date,
                    due_date: due,
                    memo: format!("Restock batch #{}", i + 1),
                    is_tax_inclusive: i % 4 == 0,
                    allow_negative_stock: false,
                    currency_code: None,
                    exchange_rate_to_base: None,
                    lines: vec![PurchaseLineInput {
                        item_id: Some(item.id),
                        account_id: None,
                        description: item.name.clone(),
                        quantity: 12.0,
                        unit_cost,
                        discount_bps: if i % 3 == 0 { 500 } else { 0 },
                        tax_code_id: Some(ppn_id),
                    }],
                },
            )
            .expect("purchase bill");
            open_bills.push(bill.purchase);
            posted_tx_count += 1;
        }

        // 4. 35 Sales Invoices (Item + Service, tax inclusive & exclusive, discounts)
        for i in 0..35 {
            let month = (i % 11) + 1;
            let day = (i % 24) + 1;
            let date = format!("2026-{:02}-{:02}", month, day);
            let due = format!("2026-{:02}-{:02}", (month % 12) + 1, day);
            let cust = &customers[i % customers.len()];
            let is_service = i % 5 == 0;
            let item = &items[i % items.len()];
            let inv = sales_repo::create_sale(
                &mut conn,
                CreateSaleRequest {
                    invoice_no: None,
                    card_id: cust.id,
                    doc_type: "Invoice".to_string(),
                    layout: if is_service { "Service".to_string() } else { "Item".to_string() },
                    date,
                    due_date: due,
                    memo: format!("Commercial sale #{}", i + 1),
                    is_tax_inclusive: i % 3 == 0,
                    allow_negative_stock: false,
                    currency_code: None,
                    exchange_rate_to_base: None,
                    lines: vec![SaleLineInput {
                        item_id: if is_service { None } else { Some(item.id) },
                        account_id: if is_service { Some(sales_svc) } else { None },
                        description: if is_service {
                            "Enterprise Support Fee".to_string()
                        } else {
                            item.name.clone()
                        },
                        quantity: if is_service { 1.0 } else { 4.0 },
                        unit_price: if is_service { 3_500_000_00 } else { item.standard_sell_price },
                        discount_bps: if i % 4 == 0 { 250 } else { 0 },
                        tax_code_id: Some(ppn_id),
                    }],
                },
            )
            .expect("sales invoice");
            open_invoices.push(inv.sale);
            posted_tx_count += 1;
        }

        // 5. 3 Multi-Currency Invoices (USD & SGD)
        for (idx, (ccy, rate, foreign_price)) in [
            ("USD", 160_000_000_i64, 50_000_i64),  // $500 @ 16,000 = Rp 8,000,000
            ("SGD", 120_000_000_i64, 80_000_i64),  // S$800 @ 12,000 = Rp 9,600,000
            ("USD", 162_500_000_i64, 120_000_i64), // $1,200 @ 16,250 = Rp 19,500,000
        ]
        .iter()
        .enumerate()
        {
            let inv = sales_repo::create_sale(
                &mut conn,
                CreateSaleRequest {
                    invoice_no: None,
                    card_id: customers[idx % customers.len()].id,
                    doc_type: "Invoice".to_string(),
                    layout: "Service".to_string(),
                    date: format!("2026-{:02}-15", idx + 4),
                    due_date: format!("2026-{:02}-15", idx + 5),
                    memo: format!("International {} retainer", ccy),
                    is_tax_inclusive: false,
                    allow_negative_stock: false,
                    currency_code: Some((*ccy).to_string()),
                    exchange_rate_to_base: Some(*rate),
                    lines: vec![SaleLineInput {
                        item_id: None,
                        account_id: Some(sales_svc),
                        description: format!("{} Export Service", ccy),
                        quantity: 1.0,
                        unit_price: *foreign_price,
                        discount_bps: 0,
                        tax_code_id: None,
                    }],
                },
            )
            .expect("multi-currency invoice");
            open_invoices.push(inv.sale);
            posted_tx_count += 1;
        }

        // 6. 20 Customer Receive Payments (partial & full)
        for (i, sale) in open_invoices.iter().take(20).enumerate() {
            let pay_amt = if i % 2 == 0 { sale.total_amount } else { sale.total_amount / 2 };
            payment_repo::record_customer_payment(
                &mut conn,
                RecordPaymentRequest {
                    payment_no: None,
                    card_id: sale.card_id,
                    bank_account_id: if i % 2 == 0 { bank_bca } else { bank_mandiri },
                    date: format!("2026-{:02}-26", (i % 11) + 1),
                    memo: format!("Receipt for {}", sale.invoice_no),
                    allocations: vec![PaymentAllocationInput {
                        target_id: sale.id,
                        amount_applied: pay_amt,
                    }],
                },
            )
            .expect("customer receipt");
            posted_tx_count += 1;
        }

        // 7. 15 Supplier Pay Bills (partial & full)
        for (i, bill) in open_bills.iter().take(15).enumerate() {
            let pay_amt = if i % 3 == 0 { bill.total_amount / 2 } else { bill.total_amount };
            payment_repo::record_supplier_payment(
                &mut conn,
                RecordPaymentRequest {
                    payment_no: None,
                    card_id: bill.card_id,
                    bank_account_id: bank_bca,
                    date: format!("2026-{:02}-27", (i % 11) + 1),
                    memo: format!("Payment for {}", bill.bill_no),
                    allocations: vec![PaymentAllocationInput {
                        target_id: bill.id,
                        amount_applied: pay_amt,
                    }],
                },
            )
            .expect("supplier payment");
            posted_tx_count += 1;
        }

        // 8. 4 Sales Credit Notes & 2 Purchase Debit Notes (Returns)
        for i in 0..4 {
            let item = &items[i];
            sales_repo::create_sale(
                &mut conn,
                CreateSaleRequest {
                    invoice_no: None,
                    card_id: customers[i].id,
                    doc_type: "CreditNote".to_string(),
                    layout: "Item".to_string(),
                    date: format!("2026-{:02}-20", i + 6),
                    due_date: format!("2026-{:02}-20", i + 6),
                    memo: "Customer return".to_string(),
                    is_tax_inclusive: false,
                    allow_negative_stock: false,
                    currency_code: None,
                    exchange_rate_to_base: None,
                    lines: vec![SaleLineInput {
                        item_id: Some(item.id),
                        account_id: None,
                        description: item.name.clone(),
                        quantity: 1.0,
                        unit_price: item.standard_sell_price,
                        discount_bps: 0,
                        tax_code_id: Some(ppn_id),
                    }],
                },
            )
            .expect("sales return");
            posted_tx_count += 1;
        }
        for i in 0..2 {
            let item = &items[i];
            purchases_repo::create_purchase(
                &mut conn,
                CreatePurchaseRequest {
                    bill_no: None,
                    card_id: suppliers[i].id,
                    doc_type: "DebitNote".to_string(),
                    layout: "Item".to_string(),
                    date: format!("2026-{:02}-21", i + 7),
                    due_date: format!("2026-{:02}-21", i + 7),
                    memo: "Supplier return".to_string(),
                    is_tax_inclusive: false,
                    allow_negative_stock: false,
                    currency_code: None,
                    exchange_rate_to_base: None,
                    lines: vec![PurchaseLineInput {
                        item_id: Some(item.id),
                        account_id: None,
                        description: item.name.clone(),
                        quantity: 1.0,
                        unit_cost: item.standard_buy_price,
                        discount_bps: 0,
                        tax_code_id: Some(ppn_id),
                    }],
                },
            )
            .expect("purchase return");
            posted_tx_count += 1;
        }

        // 9. 12 Banking Spend Money + 4 Receive Money + 2 Inter-Bank Transfers
        for m in 1..=12 {
            banking_repo::record_spend_money(
                &mut conn,
                SpendMoneyRequest {
                    pay_from_account_id: bank_bca,
                    card_id: None,
                    date: format!("2026-{:02}-25", m),
                    journal_no: None,
                    reference_no: format!("OPEX-{:02}", m),
                    memo: format!("Month {} payroll & rent", m),
                    tax_inclusive: false,
                    lines: vec![
                        BankingAllocationLine {
                            account_id: salary_exp,
                            amount: 6_500_000_00,
                            tax_code_id: None,
                            line_memo: "Staff salary".to_string(),
                        },
                        BankingAllocationLine {
                            account_id: rent_exp,
                            amount: 2_000_000_00,
                            tax_code_id: None,
                            line_memo: "Office rent".to_string(),
                        },
                    ],
                },
            )
            .expect("spend money");
            posted_tx_count += 1;
        }
        for q in 1..=4 {
            banking_repo::record_receive_money(
                &mut conn,
                ReceiveMoneyRequest {
                    deposit_to_account_id: bank_mandiri,
                    card_id: None,
                    date: format!("2026-{:02}-28", q * 3),
                    journal_no: None,
                    reference_no: format!("INT-Q{}", q),
                    memo: format!("Q{} bank interest", q),
                    tax_inclusive: false,
                    lines: vec![BankingAllocationLine {
                        account_id: other_inc,
                        amount: 450_000_00,
                        tax_code_id: None,
                        line_memo: "Interest income".to_string(),
                    }],
                },
            )
            .expect("receive interest");
            posted_tx_count += 1;
        }
        for i in 1..=2 {
            banking_repo::record_transfer_money(
                &mut conn,
                TransferMoneyRequest {
                    from_account_id: bank_bca,
                    to_account_id: bank_mandiri,
                    amount: 10_000_000_00,
                    date: format!("2026-{:02}-15", i * 5),
                    journal_no: None,
                    reference_no: format!("XFER-{}", i),
                    memo: "Treasury rebalance".to_string(),
                },
            )
            .expect("transfer");
            posted_tx_count += 1;
        }

        // 10. 6 General Journals + 4 Inventory Stock Opname Adjustments
        for i in 1..=6 {
            journal_repo::record_journal_entry(
                &mut conn,
                RecordJournalEntryRequest {
                    journal_no: None,
                    date: format!("2026-{:02}-28", i * 2),
                    reference_no: format!("UTIL-{}", i),
                    memo: format!("Bi-monthly utility accrual #{}", i),
                    card_id: None,
                    lines: vec![
                        JournalLineInput {
                            account_id: util_exp,
                            debit: 750_000_00,
                            credit: 0,
                            tax_code_id: None,
                            line_memo: "Electricity & fiber".to_string(),
                            auto_split_tax: false,
                        },
                        JournalLineInput {
                            account_id: bank_mandiri,
                            debit: 0,
                            credit: 750_000_00,
                            tax_code_id: None,
                            line_memo: "Auto-debit".to_string(),
                            auto_split_tax: false,
                        },
                    ],
                },
            )
            .expect("general journal");
            posted_tx_count += 1;
        }
        for (idx, item) in items.iter().enumerate() {
            let delta = if idx % 2 == 0 { -1.0 } else { 2.0 };
            inventory_repo::adjust_inventory(
                &mut conn,
                AdjustInventoryRequest {
                    date: "2026-12-20".to_string(),
                    reference_no: format!("OPN-2026-{}", idx + 1),
                    memo: "Year-end physical stock count".to_string(),
                    movement_type: "StockOpname".to_string(),
                    lines: vec![InventoryAdjustmentLineInput {
                        item_id: item.id,
                        quantity_change: delta,
                        unit_cost: None,
                        contra_account_id: cogs_acc,
                        line_memo: "Physical count variance".to_string(),
                    }],
                },
            )
            .expect("stock opname");
            posted_tx_count += 1;
        }

        assert!(
            posted_tx_count >= 120,
            "Stress test must post 100+ mixed transactions (posted {})",
            posted_tx_count
        );

        // ====================================================================
        // AUDIT VERIFICATION BEFORE YEAR-END CLOSE
        // ====================================================================
        let audit_pre = report_engine::run_company_data_auditor(&conn, "2026-12-31").unwrap();
        assert_eq!(audit_pre.error_count, 0, "All 6 auditor checks must have 0 errors");
        assert_eq!(audit_pre.pass_count, 6, "All 6 Company Data Auditor checks must PASS");
        assert_eq!(audit_pre.overall_status, "Pass");

        let tb = report_engine::generate_trial_balance(&conn, "2026-01-01", "2026-12-31").unwrap();
        assert!(tb.is_balanced);
        assert_eq!(tb.total_ending_debit, tb.total_ending_credit);

        let pnl = report_engine::generate_profit_and_loss(&conn, "2026-01-01", "2026-12-31").unwrap();
        let bs = report_engine::generate_balance_sheet(&conn, "2026-12-31").unwrap();
        assert!(bs.is_balanced, "Balance Sheet must satisfy Assets == Liabilities + Equity");
        assert_eq!(bs.total_assets, bs.total_liabilities_and_equity);
        assert_eq!(
            bs.current_year_earnings, pnl.net_profit,
            "Balance Sheet Current Year Earnings must equal P&L Net Profit to the exact sen"
        );

        // ====================================================================
        // EXECUTE YEAR-END CLOSING & VERIFY POST-CLOSE STATE
        // ====================================================================
        let closed = fiscal_repo::close_fiscal_year(
            &mut conn,
            None,
            CloseFiscalYearRequest {
                closing_date: "2026-12-31".to_string(),
                memo: Some("FY 2026 Stress Test Closing".to_string()),
            },
        )
        .expect("close fiscal year");

        assert_eq!(closed.closing_journal_no, "CL-2026-0001");
        assert_eq!(closed.net_profit_transferred, pnl.net_profit);
        assert_eq!(closed.new_fiscal_year, 2027);

        // Verify ALL P&L Detail accounts are reset to 0 and Retained Earnings holds exact net profit
        let post_accounts = account_repo::list_accounts(&conn).unwrap();
        for acc in &post_accounts {
            if acc.account_type == "Detail"
                && matches!(
                    acc.classification.as_str(),
                    "Income" | "OtherIncome" | "CostOfSales" | "Expense" | "OtherExpense"
                )
            {
                assert_eq!(
                    acc.current_balance, 0,
                    "P&L account {} {} must be 0 after Year-End Close",
                    acc.code, acc.name
                );
            }
        }
        assert_eq!(
            account_repo::get_account_by_id(&conn, retained).unwrap().current_balance,
            pnl.net_profit
        );

        // Balance Sheet & Auditor still 100% balanced and passing after Year-End Close
        let bs_post = report_engine::generate_balance_sheet(&conn, "2026-12-31").unwrap();
        assert!(bs_post.is_balanced);
        assert_eq!(bs_post.total_assets, bs_post.total_liabilities_and_equity);
        assert_eq!(bs_post.current_year_earnings, 0);

        let audit_post = report_engine::run_company_data_auditor(&conn, "2026-12-31").unwrap();
        assert_eq!(audit_post.error_count, 0);
        assert_eq!(audit_post.pass_count, 6);

        // Closing journal itself cannot be voided, and locked period blocks backdated entries
        assert!(void_journal(&mut conn, closed.closing_journal_id).is_err());
        assert!(account_repo::save_opening_balances(&mut conn, vec![]).is_err());
    }

    #[test]
    fn mobile_uri_and_path_traversal_guards_reject_unsafe_paths() {
        use std::path::Path;
        assert!(db::is_content_uri("content://com.android.providers.downloads/document/1"));
        assert!(db::is_content_uri("CONTENT://example/item"));
        assert!(!db::is_content_uri("/data/user/0/com.veloledger.app/files/backup.vlb"));

        assert!(db::validate_safe_file_path(Path::new("")).is_err());
        assert!(db::validate_safe_file_path(Path::new("content://authority/doc/12")).is_err());
        assert!(db::validate_safe_file_path(Path::new("../secret.sqlite")).is_err());
        assert!(db::validate_safe_file_path(Path::new("backups/VeloLedger_2026.vlb")).is_ok());
    }
}

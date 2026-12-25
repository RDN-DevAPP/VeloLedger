use crate::commands::fiscal_commands::resolve_export_dir;
use crate::db::{validate_safe_file_path, Database};
use crate::error::AppResult;
use crate::models::{
    AgingReport, BalanceSheetReport, CashFlowReport, CompanyAuditReport, ExportReportRequest,
    FinancialAnalytics, FindTransactionsQuery, FoundTransactionRow, GeneralLedgerReport,
    InventoryValuationReport, ProfitAndLossReport, ToDoListSummary, TrialBalanceReport,
};
use crate::reports::{engine, export};
use crate::security::{require_permission, Permission, SessionState};
use std::path::Path;
use tauri::{AppHandle, State};

#[tauri::command]
pub fn get_trial_balance(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    start_date: String,
    end_date: String,
) -> AppResult<TrialBalanceReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_trial_balance(&conn, &start_date, &end_date)
}

#[tauri::command]
pub fn get_profit_and_loss(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    start_date: String,
    end_date: String,
) -> AppResult<ProfitAndLossReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_profit_and_loss(&conn, &start_date, &end_date)
}

#[tauri::command]
pub fn get_balance_sheet(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    as_of_date: String,
) -> AppResult<BalanceSheetReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_balance_sheet(&conn, &as_of_date)
}

#[tauri::command]
pub fn get_cash_flow(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    start_date: String,
    end_date: String,
) -> AppResult<CashFlowReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_cash_flow(&conn, &start_date, &end_date)
}

#[tauri::command]
pub fn get_general_ledger(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    account_id: Option<i64>,
    start_date: String,
    end_date: String,
) -> AppResult<GeneralLedgerReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_general_ledger(&conn, account_id, &start_date, &end_date)
}

#[tauri::command]
pub fn get_ar_aging(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    as_of_date: String,
) -> AppResult<AgingReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_ar_aging(&conn, &as_of_date)
}

#[tauri::command]
pub fn get_ap_aging(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    as_of_date: String,
) -> AppResult<AgingReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_ap_aging(&conn, &as_of_date)
}

#[tauri::command]
pub fn get_inventory_valuation(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
) -> AppResult<InventoryValuationReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::generate_inventory_valuation(&conn)
}

#[tauri::command]
pub fn get_financial_analytics(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    fiscal_year: i32,
) -> AppResult<FinancialAnalytics> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    engine::get_financial_analytics(&conn, fiscal_year)
}

#[tauri::command]
pub fn run_company_data_auditor(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    as_of_date: String,
) -> AppResult<CompanyAuditReport> {
    require_permission(&session, Permission::ViewFinancialReports)?;
    let conn = db.lock()?;
    engine::run_company_data_auditor(&conn, &as_of_date)
}

#[tauri::command]
pub fn find_transactions(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    query: FindTransactionsQuery,
) -> AppResult<Vec<FoundTransactionRow>> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    engine::find_transactions(&conn, query)
}

#[tauri::command]
pub fn get_todo_list(
    db: State<'_, Database>,
    session: State<'_, SessionState>,
    as_of_date: String,
) -> AppResult<ToDoListSummary> {
    require_permission(&session, Permission::ReadBasic)?;
    let conn = db.lock()?;
    engine::get_todo_list(&conn, &as_of_date)
}

#[tauri::command]
pub fn export_report_file(
    app: AppHandle,
    session: State<'_, SessionState>,
    mut request: ExportReportRequest,
) -> AppResult<String> {
    require_permission(&session, Permission::ReadBasic)?;
    let raw_path = request.file_path.trim().to_string();
    let fmt = if request.format.trim().eq_ignore_ascii_case("csv") {
        "csv"
    } else {
        "xlsx"
    };

    if raw_path.is_empty() {
        let export_dir = resolve_export_dir(&app)?;
        let safe_slug: String = request
            .report_title
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .collect();
        let file_name = format!("VeloLedger_{}.{}", safe_slug.trim_matches('_'), fmt);
        request.file_path = export_dir.join(file_name).to_string_lossy().to_string();
    } else {
        let candidate = Path::new(&raw_path);
        validate_safe_file_path(candidate)?;
        // Bare filenames (e.g. from mobile fallback) are resolved inside the sandbox export folder
        let is_bare_filename = candidate.components().count() == 1
            && !raw_path.contains('/')
            && !raw_path.contains('\\');
        if is_bare_filename {
            let export_dir = resolve_export_dir(&app)?;
            request.file_path = export_dir.join(candidate).to_string_lossy().to_string();
        }
    }

    export::export_report_file(request)
}

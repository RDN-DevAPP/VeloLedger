use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalEntry {
    pub id: i64,
    pub journal_no: String,
    pub date: String,
    pub reference_no: String,
    pub memo: String,
    pub source_module: String,
    pub card_id: Option<i64>,
    pub status: String,
    pub is_posted: bool,
    pub created_at: String,
}

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalLine {
    pub id: i64,
    pub journal_entry_id: i64,
    pub account_id: i64,
    pub debit: i64,
    pub credit: i64,
    pub tax_code_id: Option<i64>,
    pub line_memo: String,
    pub is_reconciled: bool,
    pub reconciliation_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalLineInput {
    pub account_id: i64,
    pub debit: i64,
    pub credit: i64,
    pub tax_code_id: Option<i64>,
    pub line_memo: String,
    #[serde(default)]
    pub auto_split_tax: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordJournalEntryRequest {
    pub journal_no: Option<String>,
    pub date: String,
    pub reference_no: String,
    pub memo: String,
    pub card_id: Option<i64>,
    pub lines: Vec<JournalLineInput>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct JournalFilter {
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub source_module: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalEntryListItem {
    pub id: i64,
    pub journal_no: String,
    pub date: String,
    pub reference_no: String,
    pub memo: String,
    pub source_module: String,
    pub card_id: Option<i64>,
    pub card_name: Option<String>,
    pub status: String,
    pub total_debit: i64,
    pub total_credit: i64,
    pub line_count: i64,
    pub has_reconciled_lines: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnrichedJournalLine {
    pub id: i64,
    pub journal_entry_id: i64,
    pub account_id: i64,
    pub account_code: String,
    pub account_name: String,
    pub debit: i64,
    pub credit: i64,
    pub tax_code_id: Option<i64>,
    pub tax_code: Option<String>,
    pub line_memo: String,
    pub is_reconciled: bool,
    pub reconciliation_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JournalEntryDetail {
    pub entry: JournalEntryListItem,
    pub lines: Vec<EnrichedJournalLine>,
}

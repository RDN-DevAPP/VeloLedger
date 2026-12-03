use crate::db::validate_safe_file_path;
use crate::error::{AppError, AppResult};
use crate::models::ExportReportRequest;
use chrono::Utc;
use rust_xlsxwriter::{Color, Format, FormatAlign, FormatBorder, Workbook};
use std::fs::File;
use std::io::Write;
use std::path::Path;

fn format_money_plain(minor_units: i64, currency_code: &str) -> String {
    let is_neg = minor_units < 0;
    let abs = minor_units.unsigned_abs();
    let major = abs / 100;
    let minor = abs % 100;
    let is_idr = currency_code.eq_ignore_ascii_case("IDR");
    let thou_sep = if is_idr { '.' } else { ',' };
    let dec_sep = if is_idr { ',' } else { '.' };

    let digits = major.to_string();
    let mut grouped = String::with_capacity(digits.len() + digits.len() / 3);
    for (idx, ch) in digits.chars().rev().enumerate() {
        if idx > 0 && idx % 3 == 0 {
            grouped.push(thou_sep);
        }
        grouped.push(ch);
    }
    let major_str: String = grouped.chars().rev().collect();
    let prefix = if is_idr { "Rp " } else { "" };
    format!(
        "{}{}{}{}{:02}",
        if is_neg { "-" } else { "" },
        prefix,
        major_str,
        dec_sep,
        minor
    )
}

fn csv_escape(value: &str) -> String {
    // Prevent spreadsheet formula injection on text cells starting with =, @, tab, or CR
    let safe_val = if value.starts_with('=')
        || value.starts_with('@')
        || value.starts_with('\t')
        || value.starts_with('\r')
    {
        format!("'{value}")
    } else {
        value.to_string()
    };
    if safe_val.contains(',')
        || safe_val.contains('"')
        || safe_val.contains('\n')
        || safe_val.contains('\r')
    {
        format!("\"{}\"", safe_val.replace('"', "\"\""))
    } else {
        safe_val
    }
}

pub fn export_report_file(req: ExportReportRequest) -> AppResult<String> {
    let path = Path::new(req.file_path.trim());
    if req.file_path.trim().is_empty() {
        return Err(AppError::Validation("Export file path is required.".to_string()));
    }
    validate_safe_file_path(path)?;
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| AppError::Internal(format!("Failed to create export folder: {e}")))?;
        }
    }

    let fmt = req.format.trim().to_lowercase();
    if fmt == "csv" {
        export_csv(path, &req)?;
    } else {
        export_xlsx(path, &req)?;
    }

    Ok(req.file_path)
}

fn export_csv(path: &Path, req: &ExportReportRequest) -> AppResult<()> {
    let mut file = File::create(path)
        .map_err(|e| AppError::Internal(format!("Failed to create CSV file: {e}")))?;

    // UTF-8 BOM so Microsoft Excel on Windows opens UTF-8 seamlessly
    file.write_all(&[0xEF, 0xBB, 0xBF])
        .map_err(|e| AppError::Internal(format!("Failed writing CSV BOM: {e}")))?;

    writeln!(file, "{}", csv_escape(&req.company_name))
        .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;
    if !req.npwp.trim().is_empty() {
        writeln!(file, "{}", csv_escape(&format!("NPWP: {}", req.npwp.trim())))
            .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;
    }
    writeln!(file, "{}", csv_escape(&req.report_title))
        .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;
    writeln!(file, "{}", csv_escape(&req.period_label))
        .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;
    writeln!(file)
        .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;

    let header_line: Vec<String> = req.headers.iter().map(|h| csv_escape(h)).collect();
    writeln!(file, "{}", header_line.join(","))
        .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;

    for row in &req.rows {
        let cells: Vec<String> = row
            .cells
            .iter()
            .map(|c| {
                if let Some(m) = c.money_minor {
                    csv_escape(&format_money_plain(m, &req.currency_code))
                } else if let Some(n) = c.number {
                    csv_escape(&format!("{:.2}", n))
                } else {
                    csv_escape(c.text.as_deref().unwrap_or(""))
                }
            })
            .collect();
        writeln!(file, "{}", cells.join(","))
            .map_err(|e| AppError::Internal(format!("CSV write error: {e}")))?;
    }

    Ok(())
}

fn export_xlsx(path: &Path, req: &ExportReportRequest) -> AppResult<()> {
    let mut workbook = Workbook::new();
    let worksheet = workbook.add_worksheet();
    let sheet_name: String = req
        .report_title
        .chars()
        .filter(|c| !matches!(c, '[' | ']' | ':' | '*' | '?' | '/' | '\\'))
        .take(31)
        .collect();
    if !sheet_name.is_empty() {
        worksheet
            .set_name(&sheet_name)
            .map_err(|e| AppError::Internal(format!("Excel sheet name error: {e}")))?;
    }

    let num_format_str = if req.currency_code.eq_ignore_ascii_case("IDR") {
        "\"Rp \"#,##0.00;-\"Rp \"#,##0.00;\"-\""
    } else {
        "#,##0.00;-#,##0.00;\"-\""
    };

    let fmt_company = Format::new()
        .set_bold()
        .set_font_size(14)
        .set_font_color(Color::RGB(0x0F172A));
    let fmt_subtitle = Format::new()
        .set_font_size(10)
        .set_font_color(Color::RGB(0x475569));
    let fmt_title = Format::new()
        .set_bold()
        .set_font_size(12)
        .set_font_color(Color::RGB(0x10B981));

    let fmt_header = Format::new()
        .set_bold()
        .set_font_color(Color::White)
        .set_background_color(Color::RGB(0x0F172A))
        .set_border_bottom(FormatBorder::Medium);

    let fmt_section = Format::new()
        .set_bold()
        .set_font_color(Color::RGB(0x0F172A))
        .set_background_color(Color::RGB(0xF1F5F9));

    let fmt_text = Format::new().set_font_color(Color::RGB(0x0F172A));
    let fmt_text_bold = Format::new()
        .set_bold()
        .set_font_color(Color::RGB(0x0F172A))
        .set_border_top(FormatBorder::Thin)
        .set_border_bottom(FormatBorder::Double);

    let fmt_money = Format::new()
        .set_num_format(num_format_str)
        .set_align(FormatAlign::Right)
        .set_font_color(Color::RGB(0x0F172A));
    let fmt_money_bold = Format::new()
        .set_bold()
        .set_num_format(num_format_str)
        .set_align(FormatAlign::Right)
        .set_font_color(Color::RGB(0x0F172A))
        .set_border_top(FormatBorder::Thin)
        .set_border_bottom(FormatBorder::Double);

    let fmt_num = Format::new()
        .set_num_format("#,##0.##")
        .set_align(FormatAlign::Right);
    let fmt_num_bold = Format::new()
        .set_bold()
        .set_num_format("#,##0.##")
        .set_align(FormatAlign::Right)
        .set_border_top(FormatBorder::Thin)
        .set_border_bottom(FormatBorder::Double);

    // Corporate Header Block
    let mut row_idx: u32 = 0;
    worksheet
        .write_string_with_format(row_idx, 0, &req.company_name, &fmt_company)
        .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
    row_idx += 1;

    if !req.npwp.trim().is_empty() {
        worksheet
            .write_string_with_format(row_idx, 0, format!("NPWP: {}", req.npwp.trim()), &fmt_subtitle)
            .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
        row_idx += 1;
    }

    worksheet
        .write_string_with_format(row_idx, 0, &req.report_title, &fmt_title)
        .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
    row_idx += 1;

    let generated_at = Utc::now().format("%Y-%m-%d %H:%M UTC").to_string();
    worksheet
        .write_string_with_format(
            row_idx,
            0,
            format!("{}  |  Generated: {}", req.period_label, generated_at),
            &fmt_subtitle,
        )
        .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
    row_idx += 2;

    // Table Headers
    for (col_idx, header) in req.headers.iter().enumerate() {
        worksheet
            .write_string_with_format(row_idx, col_idx as u16, header, &fmt_header)
            .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
    }
    row_idx += 1;

    // Data Rows
    for row in &req.rows {
        for (col_idx, cell) in row.cells.iter().enumerate() {
            let col = col_idx as u16;
            if let Some(minor) = cell.money_minor {
                // Convert integer minor units strictly at the Excel serialization boundary
                let major = minor / 100;
                let rem = minor % 100;
                let excel_val = (major as f64) + (rem as f64) / 100.0;
                let f = if row.is_bold { &fmt_money_bold } else { &fmt_money };
                worksheet
                    .write_number_with_format(row_idx, col, excel_val, f)
                    .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
            } else if let Some(num) = cell.number {
                let f = if row.is_bold { &fmt_num_bold } else { &fmt_num };
                worksheet
                    .write_number_with_format(row_idx, col, num, f)
                    .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
            } else {
                let text = cell.text.as_deref().unwrap_or("");
                let f = if row.is_section {
                    &fmt_section
                } else if row.is_bold {
                    &fmt_text_bold
                } else {
                    &fmt_text
                };
                worksheet
                    .write_string_with_format(row_idx, col, text, f)
                    .map_err(|e| AppError::Internal(format!("Excel write error: {e}")))?;
            }
        }
        row_idx += 1;
    }

    worksheet.autofit();

    workbook
        .save(path)
        .map_err(|e| AppError::Internal(format!("Failed to save Excel workbook: {e}")))?;

    Ok(())
}

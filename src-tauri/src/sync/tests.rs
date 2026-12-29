use crate::db::{migrations, Database};
use crate::error::AppError;
use crate::models::{CreateCompanyRequest, CreateUserRequest, User};
use crate::repositories::{company_repo, security_repo};
use crate::security::{ensure_default_admin, SessionState};
use crate::sync::pairing::{
    decode_connection_string, generate_pairing_token, list_paired_devices, pair_with_admin_server,
    revoke_paired_device,
};
use crate::sync::server::{
    enable_admin_server_on_host, get_sync_status, stop_admin_server, AdminServerState,
};
use crate::sync::{
    ensure_sync_config, GeneratePairingTokenRequest, HealthResponse, PairWithServerRequest,
    WhoAmIResponse, SERVER_ID_HEADER,
};
use axum::http::StatusCode;

fn setup_db_with_admin(company_name: &str) -> (Database, User) {
    let db = Database::open_in_memory().expect("open in-memory db");
    let admin = {
        let mut conn = db.lock().expect("lock db");
        ensure_default_admin(&conn).expect("seed default admin");
        company_repo::create_company(
            &mut conn,
            CreateCompanyRequest {
                name: company_name.to_string(),
                address: "Jl. Sudirman 1".to_string(),
                phone: "021-5551234".to_string(),
                email: "admin@veloledger.local".to_string(),
                npwp: "01.000.000.0-000.000".to_string(),
                currency_code: "IDR".to_string(),
                fiscal_year: 2026,
                last_month_of_fiscal_year: 12,
                conversion_month: 1,
                accounting_periods: 12,
                coa_template: "indonesian_trading".to_string(),
            },
        )
        .expect("create company");
        security_repo::list_users(&conn)
            .expect("list users")
            .into_iter()
            .find(|u| u.role == "Admin")
            .expect("admin user")
    };
    (db, admin)
}

fn create_non_admin_user(db: &Database, username: &str, role: &str) -> User {
    let conn = db.lock().expect("lock db");
    security_repo::create_user(
        &conn,
        CreateUserRequest {
            username: username.to_string(),
            full_name: format!("{role} User"),
            password: "password123".to_string(),
            role: role.to_string(),
            is_active: Some(true),
        },
    )
    .expect("create non-admin user")
}

#[test]
fn sync_migrations_are_idempotent_and_create_all_tables() {
    let db = Database::open_in_memory().expect("open db");
    let first_device_id = {
        let conn = db.lock().expect("lock");
        let cfg = ensure_sync_config(&conn).expect("ensure config");
        assert_eq!(cfg.mode, "standalone");
        assert!(!cfg.device_id.is_empty());
        assert_eq!(cfg.listen_port, 8787);

        // Re-running migrations must be 100% idempotent and preserve device_id
        migrations::run_migrations(&conn).expect("re-run migrations");

        for table in [
            "sync_config",
            "sync_devices",
            "sync_pairing_tokens",
            "sync_outbox",
            "sync_changelog",
        ] {
            let count: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table],
                    |r| r.get(0),
                )
                .expect("check table");
            assert_eq!(count, 1, "Expected sync table '{table}' to exist");
        }
        cfg.device_id
    };

    let second_device_id = {
        let conn = db.lock().expect("lock");
        ensure_sync_config(&conn).expect("ensure config").device_id
    };
    assert_eq!(first_device_id, second_device_id);
}

#[tokio::test]
async fn two_admin_instances_have_distinct_server_ids_and_reject_cross_server_requests() {
    let (db_a, admin_a) = setup_db_with_admin("PT Alpha Nusantara");
    let (db_b, admin_b) = setup_db_with_admin("PT Beta Mandiri");

    let session_a = SessionState::new();
    session_a.set_user(Some(admin_a)).expect("set admin a");
    let state_a = AdminServerState::new();

    let session_b = SessionState::new();
    session_b.set_user(Some(admin_b)).expect("set admin b");
    let state_b = AdminServerState::new();

    let status_a = enable_admin_server_on_host(&db_a, &state_a, &session_a, "127.0.0.1", Some(0), None)
        .await
        .expect("start server A");
    let status_b = enable_admin_server_on_host(&db_b, &state_b, &session_b, "127.0.0.1", Some(0), None)
        .await
        .expect("start server B");

    assert!(status_a.running);
    assert!(status_b.running);
    assert_ne!(
        status_a.server_id, status_b.server_id,
        "Two separate Admin instances must generate distinct UUID server_ids"
    );

    let url_a = status_a.local_urls[0].clone();
    let url_b = status_b.local_urls[0].clone();

    // Generate pairing token on Server A and pair Client 1 with Server A
    let token_a = generate_pairing_token(&db_a, &state_a, &session_a, None)
        .expect("generate pairing token A");
    let client_db = Database::open_in_memory().expect("client db");
    let paired = pair_with_admin_server(
        &client_db,
        PairWithServerRequest {
            connection_string: Some(token_a.connection_string.clone()),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Kasir Cabang 1".to_string(),
            os_platform: Some("linux".to_string()),
        },
    )
    .await
    .expect("pair client with Server A");

    let client_token = {
        let conn = client_db.lock().expect("lock client");
        ensure_sync_config(&conn)
            .expect("client config")
            .client_bearer_token
            .expect("persisted bearer token")
    };

    let http = reqwest::Client::new();

    // 1. Valid request to Server A with Server A's server_id succeeds
    let ok_resp = http
        .get(format!("{url_a}/api/v1/whoami"))
        .header(SERVER_ID_HEADER, &status_a.server_id)
        .bearer_auth(&client_token)
        .send()
        .await
        .expect("whoami on A");
    assert_eq!(ok_resp.status(), StatusCode::OK);

    // 2. Cross-server request to Server A with Server B's server_id is rejected (403)
    let wrong_header_on_a = http
        .get(format!("{url_a}/api/v1/whoami"))
        .header(SERVER_ID_HEADER, &status_b.server_id)
        .bearer_auth(&client_token)
        .send()
        .await
        .expect("whoami on A with B's server_id");
    assert_eq!(wrong_header_on_a.status(), StatusCode::FORBIDDEN);

    // 3. Cross-server request to Server B using Client A's token + Server A's server_id is rejected (403)
    let cross_server_b = http
        .get(format!("{url_b}/api/v1/whoami"))
        .header(SERVER_ID_HEADER, &status_a.server_id)
        .bearer_auth(&client_token)
        .send()
        .await
        .expect("whoami on B with A's server_id");
    assert_eq!(cross_server_b.status(), StatusCode::FORBIDDEN);

    // 4. Cross-server pairing attempt: using a token from Server A against Server B's URL with A's server_id
    let token_a2 = generate_pairing_token(&db_a, &state_a, &session_a, None)
        .expect("generate second token A");
    let client_db_2 = Database::open_in_memory().expect("client db 2");
    let cross_pair_err = pair_with_admin_server(
        &client_db_2,
        PairWithServerRequest {
            connection_string: None,
            server_url: Some(url_b.clone()),
            pairing_code: Some(token_a2.code),
            expected_server_id: Some(status_a.server_id.clone()),
            device_name: "Cross Server Client".to_string(),
            os_platform: Some("android".to_string()),
        },
    )
    .await;
    assert!(
        matches!(cross_pair_err, Err(AppError::Forbidden(_))),
        "Expected cross-server pairing to be rejected with Forbidden, got: {cross_pair_err:?}"
    );

    assert_eq!(paired.server_id, status_a.server_id);
    stop_admin_server(&db_a, &state_a, &session_a)
        .await
        .expect("stop server A");
    stop_admin_server(&db_b, &state_b, &session_b)
        .await
        .expect("stop server B");
}

#[tokio::test]
async fn end_to_end_pairing_whoami_single_use_and_revocation() {
    let (admin_db, admin_user) = setup_db_with_admin("PT VeloLedger Sejahtera");
    let cashier = create_non_admin_user(&admin_db, "kasir01", "Cashier");

    let admin_session = SessionState::new();
    admin_session
        .set_user(Some(admin_user))
        .expect("login admin");
    let server_state = AdminServerState::new();

    // Start live Axum server on ephemeral port 127.0.0.1:0
    let server_status = enable_admin_server_on_host(
        &admin_db,
        &server_state,
        &admin_session,
        "127.0.0.1",
        Some(0),
        Some("https://sync.example.com".to_string()),
    )
    .await
    .expect("enable admin server");
    assert!(server_status.running);
    assert!(server_status.listen_port > 0);
    let base_url = server_status.local_urls[0].clone();

    // Check /api/v1/health
    let http = reqwest::Client::new();
    let health_resp = http
        .get(format!("{base_url}/api/v1/health"))
        .send()
        .await
        .expect("GET /api/v1/health");
    assert_eq!(health_resp.status(), StatusCode::OK);
    let health: HealthResponse = health_resp.json().await.expect("parse health");
    assert_eq!(health.app, "VeloLedger");
    assert_eq!(health.version, "1.0.0");
    assert_eq!(health.server_id, server_status.server_id);
    assert_eq!(health.company_name, "PT VeloLedger Sejahtera");

    // Generate one-time pairing token for Cashier
    let token_res = generate_pairing_token(
        &admin_db,
        &server_state,
        &admin_session,
        Some(GeneratePairingTokenRequest {
            user_id: Some(cashier.id),
            expires_in_minutes: Some(15),
            public_url: None,
        }),
    )
    .expect("generate pairing token");

    let decoded =
        decode_connection_string(&token_res.connection_string).expect("decode connection string");
    assert_eq!(decoded.v, 1);
    assert_eq!(decoded.server_id, server_status.server_id);
    assert_eq!(decoded.code, token_res.code);
    assert!(decoded.urls.contains(&base_url));
    assert!(decoded
        .urls
        .contains(&"https://sync.example.com".to_string()));

    // Pair Client 1 using the Base64 Connection String
    let client_db = Database::open_in_memory().expect("client db");
    let pair_result = pair_with_admin_server(
        &client_db,
        PairWithServerRequest {
            connection_string: Some(token_res.connection_string.clone()),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Tablet Kasir Utama".to_string(),
            os_platform: Some("android".to_string()),
        },
    )
    .await
    .expect("pair client");

    assert_eq!(pair_result.server_id, server_status.server_id);
    assert_eq!(pair_result.server_url, base_url);
    assert_eq!(pair_result.device_prefix, "D01");
    assert_eq!(pair_result.user.username, "kasir01");
    assert_eq!(pair_result.user.role, "Cashier");

    // Verify client persisted mode='client', server_id, server_url, device_prefix, and bearer token
    let client_cfg = {
        let conn = client_db.lock().expect("lock client");
        ensure_sync_config(&conn).expect("read client sync_config")
    };
    assert_eq!(client_cfg.mode, "client");
    assert_eq!(client_cfg.server_id, server_status.server_id);
    assert_eq!(client_cfg.server_url.as_deref(), Some(base_url.as_str()));
    assert_eq!(client_cfg.device_prefix, "D01");
    let bearer_token = client_cfg
        .client_bearer_token
        .expect("client_bearer_token saved");
    assert_eq!(bearer_token.len(), 64);

    // Verify /api/v1/whoami succeeds with returned Bearer token + X-VeloLedger-Server-ID
    let whoami_resp = http
        .get(format!("{base_url}/api/v1/whoami"))
        .header(SERVER_ID_HEADER, &server_status.server_id)
        .bearer_auth(&bearer_token)
        .send()
        .await
        .expect("GET /api/v1/whoami");
    assert_eq!(whoami_resp.status(), StatusCode::OK);
    let whoami: WhoAmIResponse = whoami_resp.json().await.expect("parse whoami");
    assert_eq!(whoami.server_id, server_status.server_id);
    assert_eq!(whoami.device_id, pair_result.device_id);
    assert_eq!(whoami.device_prefix, "D01");
    assert_eq!(whoami.user.username, "kasir01");

    // Confirm one-time pairing code CANNOT be reused
    let second_client_db = Database::open_in_memory().expect("second client db");
    let reuse_err = pair_with_admin_server(
        &second_client_db,
        PairWithServerRequest {
            connection_string: Some(token_res.connection_string.clone()),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Attacker Device".to_string(),
            os_platform: Some("windows".to_string()),
        },
    )
    .await;
    assert!(
        matches!(reuse_err, Err(AppError::Forbidden(_))),
        "One-time pairing code must not be reusable, got: {reuse_err:?}"
    );

    // Confirm Admin status & paired devices listing
    let sync_status = get_sync_status(&admin_db, &server_state).expect("get_sync_status");
    assert_eq!(sync_status.mode, "admin_server");
    assert!(sync_status.server_running);
    assert_eq!(sync_status.paired_devices_count, 1);

    let devices = list_paired_devices(&admin_db, &admin_session).expect("list_paired_devices");
    assert_eq!(devices.len(), 1);
    assert_eq!(devices[0].device_id, pair_result.device_id);
    assert!(!devices[0].is_revoked);
    assert!(devices[0].last_seen_at.is_some());

    // Revoke paired device and confirm subsequent /api/v1/whoami immediately returns 401 Unauthorized
    revoke_paired_device(&admin_db, &admin_session, &pair_result.device_id)
        .expect("revoke paired device");

    let after_revoke_resp = http
        .get(format!("{base_url}/api/v1/whoami"))
        .header(SERVER_ID_HEADER, &server_status.server_id)
        .bearer_auth(&bearer_token)
        .send()
        .await
        .expect("whoami after revoke");
    assert_eq!(
        after_revoke_resp.status(),
        StatusCode::UNAUTHORIZED,
        "Revoked device must immediately receive 401 Unauthorized"
    );

    let sync_status_after = get_sync_status(&admin_db, &server_state).expect("status after revoke");
    assert_eq!(sync_status_after.paired_devices_count, 0);

    // Gracefully stop Admin server
    let stopped = stop_admin_server(&admin_db, &server_state, &admin_session)
        .await
        .expect("stop admin server");
    assert!(!stopped.running);
}

#[tokio::test]
async fn non_admin_users_are_blocked_from_server_and_pairing_admin_commands() {
    let (db, _admin) = setup_db_with_admin("PT RBAC Guard");
    let accountant = create_non_admin_user(&db, "akuntan", "Accountant");
    let cashier = create_non_admin_user(&db, "kasir", "Cashier");
    let viewer = create_non_admin_user(&db, "viewer", "Viewer");
    let state = AdminServerState::new();

    // Unauthenticated session is blocked
    let unauth_session = SessionState::new();
    assert!(matches!(
        enable_admin_server_on_host(&db, &state, &unauth_session, "127.0.0.1", Some(0), None).await,
        Err(AppError::Forbidden(_))
    ));
    assert!(matches!(
        generate_pairing_token(&db, &state, &unauth_session, None),
        Err(AppError::Forbidden(_))
    ));

    // Non-admin roles are all blocked from Admin server & pairing management commands
    for user in [accountant, cashier, viewer] {
        let session = SessionState::new();
        session.set_user(Some(user.clone())).expect("set user");

        assert!(
            matches!(
                enable_admin_server_on_host(&db, &state, &session, "127.0.0.1", Some(0), None).await,
                Err(AppError::Forbidden(_))
            ),
            "Role '{}' must be blocked from enable_admin_server",
            user.role
        );
        assert!(
            matches!(
                stop_admin_server(&db, &state, &session).await,
                Err(AppError::Forbidden(_))
            ),
            "Role '{}' must be blocked from stop_admin_server",
            user.role
        );
        assert!(
            matches!(
                generate_pairing_token(&db, &state, &session, None),
                Err(AppError::Forbidden(_))
            ),
            "Role '{}' must be blocked from generate_pairing_token",
            user.role
        );
        assert!(
            matches!(
                list_paired_devices(&db, &session),
                Err(AppError::Forbidden(_))
            ),
            "Role '{}' must be blocked from list_paired_devices",
            user.role
        );
        assert!(
            matches!(
                revoke_paired_device(&db, &session, "some-device"),
                Err(AppError::Forbidden(_))
            ),
            "Role '{}' must be blocked from revoke_paired_device",
            user.role
        );
    }
}

#[tokio::test]
async fn live_admin_and_two_offline_clients_converge_with_identical_balances_and_pass_auditor() {
    use crate::models::{
        BankingAllocationLine, CreateCardRequest, CreateSaleRequest, SaleLineInput,
        SpendMoneyRequest,
    };
    use crate::reports::engine::run_company_data_auditor;
    use crate::repositories::{account_repo, banking_repo, card_repo, sales_repo};
    use crate::sync::outbox::get_outbox_summary;
    use crate::sync::worker::{run_sync_now, sync_initial_snapshot};

    let (admin_db, admin_user) = setup_db_with_admin("PT Sinkron Nusantara");
    let accountant = create_non_admin_user(&admin_db, "akuntan_sync", "Accountant");
    let cashier = create_non_admin_user(&admin_db, "kasir_sync", "Cashier");

    // Seed a Customer card on Admin before pairing
    let (customer_id, bank_account_id, sales_income_id, expense_account_id) = {
        let conn = admin_db.lock().expect("lock admin");
        let card = card_repo::create_card(
            &conn,
            CreateCardRequest {
                card_code: "CUST-0001".to_string(),
                card_type: "Customer".to_string(),
                name: "PT Pelanggan Utama".to_string(),
                phone: "08123456789".to_string(),
                email: "cust@example.com".to_string(),
                address: "Jakarta".to_string(),
                npwp: String::new(),
                credit_limit: 100_000_000,
                payment_terms_days: 30,
                is_active: Some(true),
            },
        )
        .expect("create customer");

        let accounts = account_repo::list_accounts(&conn).expect("list accounts");
        let bank = accounts
            .iter()
            .find(|a| a.code == "1-1120")
            .expect("bank account")
            .id;
        let income = accounts
            .iter()
            .find(|a| a.account_type == "Detail" && a.classification == "Income")
            .expect("income account")
            .id;
        let expense = accounts
            .iter()
            .find(|a| a.account_type == "Detail" && a.classification == "Expense")
            .expect("expense account")
            .id;
        (card.id, bank, income, expense)
    };

    let admin_session = SessionState::new();
    admin_session.set_user(Some(admin_user)).expect("set admin");
    let admin_state = AdminServerState::new();

    // Start Admin server on ephemeral port 127.0.0.1:0
    let server_status = enable_admin_server_on_host(
        &admin_db,
        &admin_state,
        &admin_session,
        "127.0.0.1",
        Some(0),
        None,
    )
    .await
    .expect("start admin server");
    let bound_port = server_status.listen_port;

    // Pair Client A (D01, Cashier) and Client B (D02, Accountant)
    let token_a = generate_pairing_token(
        &admin_db,
        &admin_state,
        &admin_session,
        Some(GeneratePairingTokenRequest {
            user_id: Some(cashier.id),
            expires_in_minutes: Some(15),
            public_url: None,
        }),
    )
    .expect("token A");

    let token_b = generate_pairing_token(
        &admin_db,
        &admin_state,
        &admin_session,
        Some(GeneratePairingTokenRequest {
            user_id: Some(accountant.id),
            expires_in_minutes: Some(15),
            public_url: None,
        }),
    )
    .expect("token B");

    let client_a_db = Database::open_in_memory().expect("client A db");
    let pair_a = pair_with_admin_server(
        &client_a_db,
        PairWithServerRequest {
            connection_string: Some(token_a.connection_string),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Kasir-A".to_string(),
            os_platform: Some("android".to_string()),
        },
    )
    .await
    .expect("pair client A");
    assert_eq!(pair_a.device_prefix, "D01");

    let client_b_db = Database::open_in_memory().expect("client B db");
    let pair_b = pair_with_admin_server(
        &client_b_db,
        PairWithServerRequest {
            connection_string: Some(token_b.connection_string),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Akuntan-B".to_string(),
            os_platform: Some("linux".to_string()),
        },
    )
    .await
    .expect("pair client B");
    assert_eq!(pair_b.device_prefix, "D02");

    // Pull initial snapshot on both clients
    sync_initial_snapshot(&client_a_db)
        .await
        .expect("snapshot A");
    sync_initial_snapshot(&client_b_db)
        .await
        .expect("snapshot B");

    // === SIMULATE ADMIN OFFLINE ===
    stop_admin_server(&admin_db, &admin_state, &admin_session)
        .await
        .expect("stop admin server to simulate offline");

    // Client A records a Sales Invoice offline -> INV-D01-0001
    let sale_a = {
        let mut conn = client_a_db.lock().expect("lock A");
        sales_repo::create_sale(
            &mut conn,
            CreateSaleRequest {
                invoice_no: None,
                card_id: customer_id,
                doc_type: "Invoice".to_string(),
                layout: "Service".to_string(),
                date: "2026-06-15".to_string(),
                due_date: "2026-07-15".to_string(),
                memo: "Offline Service Sale from Client A".to_string(),
                is_tax_inclusive: false,
                allow_negative_stock: false,
                currency_code: Some("IDR".to_string()),
                exchange_rate_to_base: Some(10_000),
                lines: vec![SaleLineInput {
                    item_id: None,
                    account_id: Some(sales_income_id),
                    description: "Jasa Konsultasi".to_string(),
                    quantity: 1.0,
                    unit_price: 500_000_000,
                    discount_bps: 0,
                    tax_code_id: None,
                }],
            },
        )
        .expect("offline sale A")
    };
    assert_eq!(sale_a.sale.invoice_no, "INV-D01-0001");

    // Client B records a Banking Spend Money offline -> CD-D02-0001
    let spend_b = {
        let mut conn = client_b_db.lock().expect("lock B");
        banking_repo::record_spend_money(
            &mut conn,
            SpendMoneyRequest {
                pay_from_account_id: bank_account_id,
                card_id: None,
                date: "2026-06-16".to_string(),
                journal_no: None,
                reference_no: "REF-B-01".to_string(),
                memo: "Offline Office Supplies from Client B".to_string(),
                tax_inclusive: false,
                lines: vec![BankingAllocationLine {
                    account_id: expense_account_id,
                    amount: 125_000_000,
                    tax_code_id: None,
                    line_memo: "ATK Kantor".to_string(),
                }],
            },
        )
        .expect("offline spend B")
    };
    assert_eq!(spend_b.journal_no, "CD-D02-0001");

    // Verify both clients have 1 pending item in sync_outbox
    {
        let conn_a = client_a_db.lock().expect("lock A");
        assert_eq!(get_outbox_summary(&conn_a).expect("outbox A").pending_count, 1);
        let conn_b = client_b_db.lock().expect("lock B");
        assert_eq!(get_outbox_summary(&conn_b).expect("outbox B").pending_count, 1);
    }

    // Attempting sync while Admin is offline stays gracefully offline without clearing token
    let offline_res = run_sync_now(&client_a_db).await.expect("offline sync A");
    assert_eq!(offline_res.state, "offline");
    {
        let conn_a = client_a_db.lock().expect("lock A");
        assert!(ensure_sync_config(&conn_a)
            .expect("cfg A")
            .client_bearer_token
            .is_some());
    }

    // === BRING ADMIN BACK ONLINE ON SAME PORT ===
    enable_admin_server_on_host(
        &admin_db,
        &admin_state,
        &admin_session,
        "127.0.0.1",
        Some(bound_port),
        None,
    )
    .await
    .expect("restart admin server");

    // Sync Client A (pushes INV-D01-0001), then Client B (pushes CD-D02-0001 & pulls INV-D01-0001),
    // then Client A pulls CD-D02-0001
    let res_a1 = run_sync_now(&client_a_db).await.expect("sync A1");
    assert_eq!(res_a1.state, "idle");
    assert_eq!(res_a1.pushed_synced, 1);
    assert_eq!(res_a1.pushed_rejected, 0);

    let res_b1 = run_sync_now(&client_b_db).await.expect("sync B1");
    assert_eq!(res_b1.state, "idle");
    assert_eq!(res_b1.pushed_synced, 1);
    assert_eq!(res_b1.pulled_applied, 1);

    let res_a2 = run_sync_now(&client_a_db).await.expect("sync A2");
    assert_eq!(res_a2.state, "idle");
    assert_eq!(res_a2.pushed_synced, 0);
    assert_eq!(res_a2.pulled_applied, 1);

    // Verify all 3 databases (Admin, Client A, Client B) have identical account balances
    // AND pass 6/6 Company Data Auditor checks!
    let snapshot_balances = |db: &Database| -> Vec<(String, i64)> {
        let conn = db.lock().expect("lock");
        account_repo::list_accounts(&conn)
            .expect("list accounts")
            .into_iter()
            .map(|a| (a.code, a.current_balance))
            .collect()
    };

    let admin_bal = snapshot_balances(&admin_db);
    let client_a_bal = snapshot_balances(&client_a_db);
    let client_b_bal = snapshot_balances(&client_b_db);

    assert_eq!(admin_bal, client_a_bal, "Admin and Client A balances must match 100%");
    assert_eq!(admin_bal, client_b_bal, "Admin and Client B balances must match 100%");

    for (label, db) in [("Admin", &admin_db), ("Client A", &client_a_db), ("Client B", &client_b_db)] {
        let conn = db.lock().expect("lock");
        let audit = run_company_data_auditor(&conn, "2026-12-31").expect("run auditor");
        assert_eq!(
            audit.checks.len(),
            6,
            "{label} should run all 6 Company Data Auditor checks"
        );
        assert!(
            audit.checks.iter().all(|c| c.status == "Pass"),
            "{label} failed Company Data Auditor: {:?}",
            audit.checks
        );
    }

    stop_admin_server(&admin_db, &admin_state, &admin_session)
        .await
        .expect("stop admin server");
}

#[tokio::test]
async fn push_idempotency_and_rbac_plus_period_lock_rejections() {
    use crate::models::{JournalLineInput, RecordJournalEntryRequest, SetLockDateRequest};
    use crate::repositories::{account_repo, fiscal_repo};
    use crate::sync::outbox::{
        discard_rejected_outbox_item, get_outbox_summary, retry_rejected_outbox_item,
        SyncMutationPayload,
    };
    use crate::sync::worker::{run_sync_now, sync_initial_snapshot};
    use crate::sync::{PushEventInput, PushEventsRequest, PushEventsResponse};

    let (admin_db, admin_user) = setup_db_with_admin("PT Security Sync");
    let cashier = create_non_admin_user(&admin_db, "kasir_sec", "Cashier");
    let accountant = create_non_admin_user(&admin_db, "akuntan_sec", "Accountant");

    // Set a fiscal period lock through 2026-03-31 on Admin
    let (cash_id, expense_id) = {
        let conn = admin_db.lock().expect("lock admin");
        fiscal_repo::set_lock_date(
            &conn,
            Some(admin_user.id),
            SetLockDateRequest {
                lock_date: "2026-03-31".to_string(),
                notes: Some("Q1 Closed".to_string()),
            },
        )
        .expect("set lock date");
        let accounts = account_repo::list_accounts(&conn).expect("accounts");
        let cash = accounts.iter().find(|a| a.code == "1-1120").unwrap().id;
        let exp = accounts
            .iter()
            .find(|a| a.account_type == "Detail" && a.classification == "Expense")
            .unwrap()
            .id;
        (cash, exp)
    };

    let admin_session = SessionState::new();
    admin_session.set_user(Some(admin_user)).expect("set admin");
    let admin_state = AdminServerState::new();
    let status = enable_admin_server_on_host(
        &admin_db,
        &admin_state,
        &admin_session,
        "127.0.0.1",
        Some(0),
        None,
    )
    .await
    .expect("start admin server");
    let base_url = status.local_urls[0].clone();

    // Pair Cashier client
    let tok_cashier = generate_pairing_token(
        &admin_db,
        &admin_state,
        &admin_session,
        Some(GeneratePairingTokenRequest {
            user_id: Some(cashier.id),
            expires_in_minutes: Some(15),
            public_url: None,
        }),
    )
    .expect("cashier token");

    let cashier_db = Database::open_in_memory().expect("cashier db");
    let pair_cashier = pair_with_admin_server(
        &cashier_db,
        PairWithServerRequest {
            connection_string: Some(tok_cashier.connection_string),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Kasir-Sec".to_string(),
            os_platform: Some("android".to_string()),
        },
    )
    .await
    .expect("pair cashier");
    sync_initial_snapshot(&cashier_db)
        .await
        .expect("snapshot cashier");

    // 1. Cashier attempts to queue a FISCAL_LOCK event -> Admin must REJECT via RBAC
    let forbidden_uuid = "11111111-1111-4111-8111-111111111111".to_string();
    let lock_payload = serde_json::to_string(&SyncMutationPayload::SetLockDate(
        SetLockDateRequest {
            lock_date: "2026-04-30".to_string(),
            notes: Some("Unauthorized lock".to_string()),
        },
    ))
    .unwrap();
    {
        let conn = cashier_db.lock().expect("lock cashier");
        conn.execute(
            "INSERT INTO sync_outbox (event_uuid, entity_type, payload_json, status, created_at)
             VALUES (?1, 'FISCAL_LOCK', ?2, 'pending', '2026-06-20T00:00:00Z')",
            rusqlite::params![forbidden_uuid, lock_payload],
        )
        .expect("insert forbidden outbox");
    }

    let sync_cashier = run_sync_now(&cashier_db).await.expect("sync cashier");
    assert_eq!(sync_cashier.pushed_rejected, 1);
    assert_eq!(sync_cashier.pushed_synced, 0);
    {
        let conn = cashier_db.lock().expect("lock cashier");
        let summary = get_outbox_summary(&conn).expect("summary");
        assert_eq!(summary.rejected_count, 1);
        assert!(summary.recent_items[0]
            .error_message
            .as_deref()
            .unwrap_or("")
            .contains("Access denied"));

        // Test retry & discard outbox helpers
        retry_rejected_outbox_item(&conn, &forbidden_uuid).expect("retry");
        assert_eq!(get_outbox_summary(&conn).expect("summary").pending_count, 1);
    }
    let sync_cashier_retry = run_sync_now(&cashier_db).await.expect("retry sync");
    assert_eq!(sync_cashier_retry.pushed_rejected, 1);
    {
        let conn = cashier_db.lock().expect("lock cashier");
        discard_rejected_outbox_item(&conn, &forbidden_uuid).expect("discard");
        assert_eq!(get_outbox_summary(&conn).expect("summary").rejected_count, 0);
    }

    // 2. Pair Accountant client -> test Period Lock rejection AND push idempotency
    let tok_acc = generate_pairing_token(
        &admin_db,
        &admin_state,
        &admin_session,
        Some(GeneratePairingTokenRequest {
            user_id: Some(accountant.id),
            expires_in_minutes: Some(15),
            public_url: None,
        }),
    )
    .expect("acc token");

    let acc_db = Database::open_in_memory().expect("acc db");
    let pair_acc = pair_with_admin_server(
        &acc_db,
        PairWithServerRequest {
            connection_string: Some(tok_acc.connection_string),
            server_url: None,
            pairing_code: None,
            expected_server_id: None,
            device_name: "Akuntan-Sec".to_string(),
            os_platform: Some("linux".to_string()),
        },
    )
    .await
    .expect("pair acc");
    sync_initial_snapshot(&acc_db).await.expect("snapshot acc");

    let acc_token = {
        let conn = acc_db.lock().expect("lock acc");
        ensure_sync_config(&conn)
            .unwrap()
            .client_bearer_token
            .unwrap()
    };

    // Push a backdated journal (2026-03-15 <= lock_date 2026-03-31) -> rejected by Period Lock
    let backdated_payload = serde_json::to_string(&SyncMutationPayload::RecordJournal(
        RecordJournalEntryRequest {
            journal_no: Some("GJ-D02-0001".to_string()),
            date: "2026-03-15".to_string(),
            reference_no: "BACKDATE".to_string(),
            memo: "Should be rejected by period lock".to_string(),
            card_id: None,
            lines: vec![
                JournalLineInput {
                    account_id: expense_id,
                    debit: 100_000,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: "Exp".to_string(),
                    auto_split_tax: false,
                },
                JournalLineInput {
                    account_id: cash_id,
                    debit: 0,
                    credit: 100_000,
                    tax_code_id: None,
                    line_memo: "Cash".to_string(),
                    auto_split_tax: false,
                },
            ],
        },
    ))
    .unwrap();

    // Push a valid journal (2026-06-20) TWICE with the same event_uuid -> must be idempotent!
    let valid_uuid = "22222222-2222-4222-8222-222222222222".to_string();
    let valid_payload = serde_json::to_string(&SyncMutationPayload::RecordJournal(
        RecordJournalEntryRequest {
            journal_no: Some("GJ-D02-0002".to_string()),
            date: "2026-06-20".to_string(),
            reference_no: "IDEMP".to_string(),
            memo: "Idempotent journal".to_string(),
            card_id: None,
            lines: vec![
                JournalLineInput {
                    account_id: expense_id,
                    debit: 250_000,
                    credit: 0,
                    tax_code_id: None,
                    line_memo: "Exp".to_string(),
                    auto_split_tax: false,
                },
                JournalLineInput {
                    account_id: cash_id,
                    debit: 0,
                    credit: 250_000,
                    tax_code_id: None,
                    line_memo: "Cash".to_string(),
                    auto_split_tax: false,
                },
            ],
        },
    ))
    .unwrap();

    let http = reqwest::Client::new();
    let first_push: PushEventsResponse = http
        .post(format!("{base_url}/api/v1/sync/push"))
        .header(SERVER_ID_HEADER, &status.server_id)
        .bearer_auth(&acc_token)
        .json(&PushEventsRequest {
            device_id: pair_acc.device_id.clone(),
            events: vec![
                PushEventInput {
                    event_uuid: "33333333-3333-4333-8333-333333333333".to_string(),
                    entity_type: "JOURNAL".to_string(),
                    payload_json: backdated_payload,
                    created_at: "2026-06-20T00:00:00Z".to_string(),
                },
                PushEventInput {
                    event_uuid: valid_uuid.clone(),
                    entity_type: "JOURNAL".to_string(),
                    payload_json: valid_payload.clone(),
                    created_at: "2026-06-20T00:00:01Z".to_string(),
                },
            ],
        })
        .send()
        .await
        .expect("first push")
        .json()
        .await
        .expect("parse first push");

    assert_eq!(first_push.results[0].status, "rejected");
    assert!(first_push.results[0]
        .error_message
        .as_deref()
        .unwrap_or("")
        .contains("locked"));
    assert_eq!(first_push.results[1].status, "synced");
    let orig_seq = first_push.results[1].server_seq.expect("server_seq");

    // Re-push exact same event_uuid -> must return synced with SAME server_seq and ZERO duplicate journals
    let second_push: PushEventsResponse = http
        .post(format!("{base_url}/api/v1/sync/push"))
        .header(SERVER_ID_HEADER, &status.server_id)
        .bearer_auth(&acc_token)
        .json(&PushEventsRequest {
            device_id: pair_acc.device_id.clone(),
            events: vec![PushEventInput {
                event_uuid: valid_uuid,
                entity_type: "JOURNAL".to_string(),
                payload_json: valid_payload,
                created_at: "2026-06-20T00:00:01Z".to_string(),
            }],
        })
        .send()
        .await
        .expect("second push")
        .json()
        .await
        .expect("parse second push");

    assert_eq!(second_push.results[0].status, "synced");
    assert_eq!(second_push.results[0].server_seq, Some(orig_seq));

    let journal_count: i64 = {
        let conn = admin_db.lock().expect("lock admin");
        conn.query_row(
            "SELECT COUNT(*) FROM journal_entries WHERE journal_no = 'GJ-D02-0002'",
            [],
            |r| r.get(0),
        )
        .expect("count journals")
    };
    assert_eq!(journal_count, 1, "Idempotent re-push must not duplicate journals");
    assert_eq!(pair_cashier.device_prefix, "D01");

    stop_admin_server(&admin_db, &admin_state, &admin_session)
        .await
        .expect("stop admin");
}


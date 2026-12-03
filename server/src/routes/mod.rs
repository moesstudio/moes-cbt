pub mod admin;
pub mod staff;
pub mod student;

use crate::{
    auth::require_admin,
    db::{load_school_settings, now_iso},
    models::{ApiError, Question, SchoolSettings, SchoolSettingsPatch},
};
use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, Path, State},
    http::{header, HeaderMap, StatusCode, Uri},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post},
    Json, Router,
};
use rusqlite::{params, Connection};
use rust_embed::Embed;
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tokio::sync::broadcast;
use uuid::Uuid;

#[derive(Embed)]
#[folder = "../dist"]
pub struct FrontendAssets;

#[derive(Clone)]
pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub media_dir: PathBuf,
    pub violation_tx: broadcast::Sender<()>,
    pub lan_urls: Vec<String>,
    pub port: u16,
}

pub fn load_exam_questions(conn: &Connection, exam_id: &str) -> Result<Vec<Question>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, exam_id, question_type, question_text, question_image_url,
                option_a, option_b, option_c, option_d, option_e,
                option_a_image_url, option_b_image_url, option_c_image_url,
                option_d_image_url, option_e_image_url,
                correct_option, weight, order_index, created_at
         FROM questions
         WHERE exam_id = ?1
         ORDER BY order_index ASC, created_at ASC",
    )?;
    let rows = stmt.query_map(params![exam_id], |r| {
        Ok(Question {
            id: r.get(0)?,
            exam_id: r.get(1)?,
            question_type: r.get(2)?,
            question_text: r.get(3)?,
            question_image_url: r.get(4)?,
            option_a: r.get(5)?,
            option_b: r.get(6)?,
            option_c: r.get(7)?,
            option_d: r.get(8)?,
            option_e: r.get(9)?,
            option_a_image_url: r.get(10)?,
            option_b_image_url: r.get(11)?,
            option_c_image_url: r.get(12)?,
            option_d_image_url: r.get(13)?,
            option_e_image_url: r.get(14)?,
            correct_option: r.get(15)?,
            weight: r.get(16)?,
            order_index: r.get(17)?,
            created_at: r.get(18)?,
        })
    })?;
    let mut out = Vec::new();
    for item in rows {
        out.push(item?);
    }
    Ok(out)
}

async fn get_config_json() -> Response {
    let body = json!({
        "mode": "local-server",
        "apiBaseUrl": "/api"
    })
    .to_string();
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/json; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store, max-age=0"),
        ],
        body,
    )
        .into_response()
}

async fn get_server_info(State(state): State<AppState>) -> Json<Value> {
    let school_name = state
        .db
        .lock()
        .ok()
        .and_then(|conn| load_school_settings(&conn).ok())
        .map(|s| s.school_name)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "Moes CBT Server".to_string());

    Json(json!({
        "mode": "local-server",
        "port": state.port,
        "lan_urls": state.lan_urls,
        "school_name": school_name,
        "version": env!("CARGO_PKG_VERSION"),
        "platform": crate::discovery::current_platform()
    }))
}

async fn get_settings(State(state): State<AppState>) -> Result<Json<SchoolSettings>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    Ok(Json(load_school_settings(&conn)?))
}

async fn patch_settings(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(patch): Json<SchoolSettingsPatch>,
) -> Result<Json<SchoolSettings>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    let cur = load_school_settings(&conn)?;
    let now = now_iso();

    let next_school_name = patch.school_name.unwrap_or(cur.school_name);
    let next_academic_year = patch.academic_year.unwrap_or(cur.academic_year);
    let next_tagline = patch.school_tagline.unwrap_or(cur.school_tagline);
    let next_school_logo = patch.school_logo_url.unwrap_or(cur.school_logo_url);
    let next_dinas_logo = patch.dinas_logo_url.unwrap_or(cur.dinas_logo_url);
    let next_anti_cheat = patch.anti_cheat_enabled.unwrap_or(cur.anti_cheat_enabled);
    let next_fullscreen = patch.require_fullscreen.unwrap_or(cur.require_fullscreen);
    let next_tab_switch = patch.detect_tab_switch.unwrap_or(cur.detect_tab_switch);
    let next_copy_paste = patch.block_copy_paste.unwrap_or(cur.block_copy_paste);
    let next_max_vio = patch.max_violations.unwrap_or(cur.max_violations).max(1);
    let next_show_score = patch.show_score_to_student.unwrap_or(cur.show_score_to_student);
    let next_restrict = patch.restrict_exam_browser.unwrap_or(cur.restrict_exam_browser);
    let next_agents = patch.allowed_browser_agents.unwrap_or(cur.allowed_browser_agents);

    conn.execute(
        "UPDATE school_settings SET
            school_name = ?1,
            academic_year = ?2,
            school_tagline = ?3,
            school_logo_url = ?4,
            dinas_logo_url = ?5,
            anti_cheat_enabled = ?6,
            require_fullscreen = ?7,
            detect_tab_switch = ?8,
            block_copy_paste = ?9,
            max_violations = ?10,
            show_score_to_student = ?11,
            restrict_exam_browser = ?12,
            allowed_browser_agents = ?13,
            updated_at = ?14
         WHERE id = 1",
        params![
            next_school_name,
            next_academic_year,
            next_tagline,
            next_school_logo,
            next_dinas_logo,
            i64::from(next_anti_cheat),
            i64::from(next_fullscreen),
            i64::from(next_tab_switch),
            i64::from(next_copy_paste),
            next_max_vio,
            i64::from(next_show_score),
            i64::from(next_restrict),
            next_agents,
            now
        ],
    )?;

    Ok(Json(load_school_settings(&conn)?))
}

async fn upload_media(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<Value>, ApiError> {
    {
        let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
        require_admin(&conn, &headers)?;
    }

    if body.is_empty() {
        return Err(ApiError::bad_request("File upload kosong."));
    }

    let raw_hint = headers
        .get("x-filename")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("asset.webp");

    let sanitized: String = raw_hint
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let base_name = sanitized.trim_start_matches('.').trim();
    let filename = if base_name.is_empty() {
        format!("{}.webp", Uuid::new_v4())
    } else {
        format!("{}-{}", &Uuid::new_v4().to_string()[..8], base_name)
    };

    let dest = state.media_dir.join(&filename);
    std::fs::write(&dest, &body)
        .map_err(|e| ApiError::internal(format!("Gagal menyimpan media: {e}")))?;

    Ok(Json(json!({ "url": format!("/media/{}", filename) })))
}

async fn serve_media(
    State(state): State<AppState>,
    Path(rel_path): Path<String>,
) -> Result<Response, ApiError> {
    let clean = rel_path.trim_start_matches('/');
    if clean.is_empty() || clean.contains("..") || clean.contains('/') || clean.contains('\\') {
        return Err(ApiError::bad_request("Path media tidak valid."));
    }

    let full = state.media_dir.join(clean);
    let bytes = std::fs::read(&full).map_err(|_| ApiError::not_found("File media tidak ditemukan."))?;
    let mime = mime_guess::from_path(&full).first_or_octet_stream();

    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, mime.as_ref().to_string()),
            (header::CACHE_CONTROL, "public, max-age=31536000, immutable".to_string()),
        ],
        bytes,
    )
        .into_response())
}

async fn serve_spa(uri: Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    if path == "config.json" {
        return get_config_json().await;
    }

    let asset = if path.is_empty() {
        FrontendAssets::get("index.html")
    } else {
        FrontendAssets::get(path).or_else(|| FrontendAssets::get("index.html"))
    };

    match asset {
        Some(content) => {
            let lookup_path = if FrontendAssets::get(path).is_some() && !path.is_empty() {
                path
            } else {
                "index.html"
            };
            let mime = mime_guess::from_path(lookup_path).first_or_octet_stream();
            let cache = if lookup_path.starts_with("assets/") {
                "public, max-age=31536000, immutable"
            } else {
                "no-cache"
            };
            (
                StatusCode::OK,
                [
                    (header::CONTENT_TYPE, mime.as_ref().to_string()),
                    (header::CACHE_CONTROL, cache.to_string()),
                ],
                content.data.into_owned(),
            )
                .into_response()
        }
        None => (StatusCode::NOT_FOUND, "Frontend dist not embedded").into_response(),
    }
}

pub fn build_router(state: AppState) -> Router {
    let api_router = Router::new()
        .route("/server-info", get(get_server_info))
        .route("/settings", get(get_settings).patch(patch_settings))
        .route(
            "/media",
            post(upload_media).layer(DefaultBodyLimit::max(10 * 1024 * 1024)),
        )
        // Student endpoints
        .route("/student/login", post(student::login))
        .route("/student/logout", post(student::logout))
        .route("/student/exams", post(student::list_exams))
        .route("/student/exams/start", post(student::start_or_resume_exam))
        .route("/student/attempts/save", post(student::save_answer))
        .route("/student/attempts/submit", post(student::submit_attempt))
        .route("/student/violations", post(student::log_violation))
        // Staff endpoints
        .route("/staff/login", post(staff::login))
        .route("/staff/me", get(staff::me))
        .route("/staff/logout", post(staff::logout))
        .route("/staff/change-password", post(staff::change_password))
        .route("/admin/staff", get(staff::list_staff))
        .route("/admin/staff/{staff_id}/active", patch(staff::toggle_active))
        .route("/admin/staff/{staff_id}/role", patch(staff::update_role))
        // Admin endpoints
        .route("/admin/overview", get(admin::overview))
        .route("/admin/students", get(admin::list_students))
        .route("/admin/students/meta", get(admin::students_meta))
        .route("/admin/students/upsert", post(admin::upsert_student))
        .route("/admin/students/import", post(admin::import_students))
        .route("/admin/students/{student_id}", delete(admin::delete_student))
        .route("/admin/students/assign-room", post(admin::assign_room))
        .route("/admin/students/reset-device", post(admin::reset_device))
        .route("/admin/students/cards", get(admin::student_cards))
        .route("/admin/exams", get(admin::list_exams))
        .route("/admin/exams/upsert", post(admin::upsert_exam))
        .route("/admin/exams/{exam_id}/duplicate", post(admin::duplicate_exam))
        .route("/admin/exams/{exam_id}", delete(admin::delete_exam))
        .route("/admin/exams/{exam_id}/questions", get(admin::list_questions))
        .route("/admin/questions/upsert", post(admin::upsert_question))
        .route("/admin/exams/{exam_id}/questions/import", post(admin::import_questions))
        .route("/admin/questions/{question_id}", delete(admin::delete_question))
        .route("/admin/attempts", get(admin::list_attempts))
        .route("/admin/attempts/{attempt_id}", delete(admin::delete_attempt))
        .route("/admin/attempts/{attempt_id}/reopen", post(admin::reopen_attempt))
        .route("/admin/attempts/{attempt_id}/grade-essay", post(admin::grade_essay))
        .route("/admin/exams/{exam_id}/analysis", get(admin::item_analysis))
        .route("/admin/violations", get(admin::list_violations).delete(admin::clear_violations))
        .route("/admin/violations/stream", get(admin::violations_stream));

    Router::new()
        .route("/config.json", get(get_config_json))
        .route("/media/{*rel_path}", get(serve_media))
        .nest("/api", api_router)
        .fallback(serve_spa)
        .with_state(state)
}

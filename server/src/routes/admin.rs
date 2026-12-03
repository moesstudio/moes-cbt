use crate::{
    auth::{require_admin, require_staff},
    db::now_iso,
    grading::{grade_attempt, normalize_multi_choice},
    models::{
        ApiError, AttemptExamInfo, AttemptStudentInfo, Exam, ExamAttempt, ItemAnalysisResult,
        ItemAnalysisRow, OptionCounts, OverviewStats, PaginatedResult, Question, Student,
        StudentCard, Violation,
    },
    routes::{load_exam_questions, AppState},
};
use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    response::sse::{Event, KeepAlive, Sse},
    Json,
};
use chrono::{DateTime, Utc};
use futures_core::stream::Stream;
use rand::Rng;
use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::{BTreeSet, HashMap}, convert::Infallible, time::Duration};
use tokio_stream::{wrappers::BroadcastStream, StreamExt};
use uuid::Uuid;

#[derive(Deserialize)]
pub struct StudentQuery {
    pub page: Option<i64>,
    #[serde(rename = "pageSize")]
    pub page_size: Option<i64>,
    pub search: Option<String>,
    #[serde(rename = "className")]
    pub class_name: Option<String>,
    #[serde(rename = "examRoom")]
    pub exam_room: Option<String>,
    #[serde(rename = "sortBy")]
    pub sort_by: Option<String>,
}

#[derive(Deserialize)]
pub struct UpsertStudentReq {
    pub id: Option<String>,
    pub nis: String,
    pub full_name: String,
    pub class_name: String,
    pub exam_room: String,
    pub pin: Option<String>,
    pub is_active: bool,
}

#[derive(Deserialize)]
pub struct ImportedStudentRowReq {
    pub nis: String,
    pub full_name: String,
    pub class_name: String,
    pub exam_room: String,
    pub pin: String,
    pub is_active: bool,
}

#[derive(Deserialize)]
pub struct ImportStudentsReq {
    pub rows: Vec<ImportedStudentRowReq>,
}

#[derive(Deserialize)]
pub struct AssignRoomReq {
    pub student_ids: Vec<String>,
    pub exam_room: String,
}

#[derive(Deserialize)]
pub struct ResetDeviceReq {
    pub student_id: Option<String>,
    pub class_name: Option<String>,
    pub exam_room: Option<String>,
}

#[derive(Deserialize)]
pub struct CardsQuery {
    #[serde(rename = "className")]
    pub class_name: Option<String>,
    #[serde(rename = "examRoom")]
    pub exam_room: Option<String>,
    pub search: Option<String>,
}

#[derive(Deserialize)]
pub struct UpsertExamReq {
    pub id: Option<String>,
    pub actor_id: Option<String>,
    pub title: String,
    pub subject: String,
    pub target_class: String,
    pub description: String,
    pub duration_minutes: i64,
    pub token: String,
    pub is_token_active: bool,
    pub status: String,
    pub shuffle_questions: bool,
    pub shuffle_options: bool,
    pub max_violations: i64,
    pub show_result: bool,
    pub start_at: Option<String>,
    pub end_at: Option<String>,
    pub default_question_weight: Option<f64>,
}

#[derive(Deserialize)]
pub struct UpsertQuestionReq {
    pub id: Option<String>,
    pub exam_id: String,
    pub question_type: String,
    pub question_text: String,
    pub question_image_url: String,
    pub option_a: String,
    pub option_b: String,
    pub option_c: String,
    pub option_d: String,
    pub option_e: String,
    pub option_a_image_url: String,
    pub option_b_image_url: String,
    pub option_c_image_url: String,
    pub option_d_image_url: String,
    pub option_e_image_url: String,
    pub correct_option: String,
    pub weight: f64,
    pub order_index: i64,
}

#[derive(Deserialize)]
pub struct ImportQuestionItemReq {
    pub question_type: String,
    pub question_text: String,
    pub question_image_url: String,
    pub option_a: String,
    pub option_b: String,
    pub option_c: String,
    pub option_d: String,
    pub option_e: String,
    pub option_a_image_url: String,
    pub option_b_image_url: String,
    pub option_c_image_url: String,
    pub option_d_image_url: String,
    pub option_e_image_url: String,
    pub correct_option: String,
    pub weight: f64,
    pub order_index: i64,
}

#[derive(Deserialize)]
pub struct ImportQuestionsReq {
    pub items: Vec<ImportQuestionItemReq>,
}

#[derive(Deserialize)]
pub struct AttemptsQuery {
    pub page: Option<i64>,
    #[serde(rename = "pageSize")]
    pub page_size: Option<i64>,
    #[serde(rename = "examId")]
    pub exam_id: Option<String>,
    pub status: Option<String>,
    pub search: Option<String>,
    #[serde(rename = "sortBy")]
    pub sort_by: Option<String>,
}

#[derive(Deserialize)]
pub struct ReopenAttemptReq {
    pub extra_minutes: Option<i64>,
}

#[derive(Deserialize)]
pub struct GradeEssayReq {
    pub manual_scores: HashMap<String, f64>,
}

#[derive(Deserialize)]
pub struct ViolationsQuery {
    pub page: Option<i64>,
    #[serde(rename = "pageSize")]
    pub page_size: Option<i64>,
    #[serde(rename = "examId")]
    pub exam_id: Option<String>,
    #[serde(rename = "violationType")]
    pub violation_type: Option<String>,
}

#[derive(Deserialize)]
pub struct StreamTokenQuery {
    pub token: Option<String>,
}

pub async fn overview(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<OverviewStats>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let total_students: i64 =
        conn.query_row("SELECT COUNT(*) FROM students", [], |r| r.get(0))?;
    let active_students: i64 =
        conn.query_row("SELECT COUNT(*) FROM students WHERE is_active = 1", [], |r| r.get(0))?;
    let locked_devices: i64 = conn.query_row(
        "SELECT COUNT(*) FROM students WHERE active_session_token IS NOT NULL AND active_session_token != ''",
        [],
        |r| r.get(0),
    )?;
    let total_exams: i64 = conn.query_row("SELECT COUNT(*) FROM exams", [], |r| r.get(0))?;
    let active_exams: i64 =
        conn.query_row("SELECT COUNT(*) FROM exams WHERE status = 'active'", [], |r| r.get(0))?;
    let attempts_in_progress: i64 = conn.query_row(
        "SELECT COUNT(*) FROM exam_attempts WHERE status = 'in_progress'",
        [],
        |r| r.get(0),
    )?;
    let attempts_submitted: i64 = conn.query_row(
        "SELECT COUNT(*) FROM exam_attempts WHERE status = 'submitted'",
        [],
        |r| r.get(0),
    )?;
    let attempts_disqualified: i64 = conn.query_row(
        "SELECT COUNT(*) FROM exam_attempts WHERE status = 'disqualified'",
        [],
        |r| r.get(0),
    )?;
    let avg_score: f64 = conn
        .query_row(
            "SELECT COALESCE(AVG(score), 0.0) FROM exam_attempts WHERE status != 'in_progress'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);
    let avg_score = (avg_score * 100.0).round() / 100.0;
    let total_violations: i64 =
        conn.query_row("SELECT COUNT(*) FROM violations", [], |r| r.get(0))?;

    let mut stmt = conn.prepare(
        "SELECT v.id, v.attempt_id, v.exam_id, v.student_id, v.violation_type, v.details, v.created_at,
                COALESCE(s.full_name, 'Siswa'), COALESCE(s.nis, '-'), COALESCE(s.class_name, '-'),
                COALESCE(e.title, '-')
         FROM violations v
         LEFT JOIN students s ON s.id = v.student_id
         LEFT JOIN exams e ON e.id = v.exam_id
         ORDER BY v.created_at DESC
         LIMIT 20",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Violation {
            id: r.get(0)?,
            attempt_id: r.get(1)?,
            exam_id: r.get(2)?,
            student_id: r.get(3)?,
            violation_type: r.get(4)?,
            details: r.get(5)?,
            created_at: r.get(6)?,
            student_name: Some(r.get(7)?),
            nis: Some(r.get(8)?),
            class_name: Some(r.get(9)?),
            exam_title: Some(r.get(10)?),
        })
    })?;
    let mut recent_violations = Vec::new();
    for item in rows {
        recent_violations.push(item?);
    }

    Ok(Json(OverviewStats {
        total_students,
        active_students,
        locked_devices,
        total_exams,
        active_exams,
        attempts_in_progress,
        attempts_submitted,
        attempts_disqualified,
        avg_score,
        total_violations,
        recent_violations,
    }))
}

pub async fn list_students(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<StudentQuery>,
) -> Result<Json<PaginatedResult<Student>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let mut stmt = conn.prepare(
        "SELECT id, nis, full_name, class_name, exam_room, is_active, active_session_token, last_login_at, created_at
         FROM students",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Student {
            id: r.get(0)?,
            nis: r.get(1)?,
            full_name: r.get(2)?,
            class_name: r.get(3)?,
            exam_room: r.get(4)?,
            is_active: r.get::<_, i64>(5)? != 0,
            active_session_token: r.get(6)?,
            last_login_at: r.get(7)?,
            created_at: r.get(8)?,
        })
    })?;

    let search = q.search.unwrap_or_default().trim().to_lowercase();
    let class_filter = q.class_name.unwrap_or_default();
    let room_filter = q.exam_room.unwrap_or_default();
    let sort_by = q.sort_by.unwrap_or_else(|| "class_asc".to_string());

    let mut filtered = Vec::new();
    for item in rows {
        let s = item?;
        if !class_filter.is_empty() && s.class_name != class_filter {
            continue;
        }
        if !room_filter.is_empty() && s.exam_room != room_filter {
            continue;
        }
        if !search.is_empty()
            && !s.nis.to_lowercase().contains(&search)
            && !s.full_name.to_lowercase().contains(&search)
        {
            continue;
        }
        filtered.push(s);
    }

    filtered.sort_by(|a, b| match sort_by.as_str() {
        "name_asc" => a.full_name.cmp(&b.full_name).then_with(|| a.nis.cmp(&b.nis)),
        "name_desc" => b.full_name.cmp(&a.full_name).then_with(|| a.nis.cmp(&b.nis)),
        "nis_asc" => a.nis.cmp(&b.nis),
        "nis_desc" => b.nis.cmp(&a.nis),
        "room_asc" => {
            let ra = if a.exam_room.is_empty() { "zzz" } else { &a.exam_room };
            let rb = if b.exam_room.is_empty() { "zzz" } else { &b.exam_room };
            ra.cmp(rb).then_with(|| a.full_name.cmp(&b.full_name))
        }
        "newest" => b.created_at.cmp(&a.created_at),
        _ => a.class_name.cmp(&b.class_name).then_with(|| a.full_name.cmp(&b.full_name)),
    });

    let total = filtered.len() as i64;
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(20).clamp(1, 200);
    let start = ((page - 1) * page_size) as usize;
    let data = if start < filtered.len() {
        let end = (start + page_size as usize).min(filtered.len());
        filtered[start..end].to_vec()
    } else {
        Vec::new()
    };

    Ok(Json(PaginatedResult {
        data,
        total,
        page,
        page_size,
    }))
}

pub async fn students_meta(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let mut classes = BTreeSet::new();
    let mut rooms = BTreeSet::new();
    let mut stmt = conn.prepare("SELECT class_name, exam_room FROM students")?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    for row in rows {
        let (cls, rm) = row?;
        if !cls.trim().is_empty() {
            classes.insert(cls);
        }
        if !rm.trim().is_empty() {
            rooms.insert(rm);
        }
    }

    Ok(Json(json!({
        "classes": classes.into_iter().collect::<Vec<_>>(),
        "rooms": rooms.into_iter().collect::<Vec<_>>()
    })))
}

pub async fn upsert_student(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<UpsertStudentReq>,
) -> Result<Json<Student>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;

    let clean_nis = req.nis.trim().to_string();
    if clean_nis.is_empty() || req.full_name.trim().is_empty() {
        return Err(ApiError::bad_request("NIS dan nama lengkap wajib diisi."));
    }

    if let Some(ref id) = req.id {
        let exists: Option<String> = conn
            .query_row("SELECT pin_plain FROM students WHERE id = ?1", params![id], |r| r.get(0))
            .optional()?;
        let cur_pin = exists.ok_or_else(|| ApiError::not_found("Siswa tidak ditemukan."))?;
        let next_pin = match req.pin.as_deref().map(str::trim) {
            Some(p) if !p.is_empty() => p.to_string(),
            _ => cur_pin,
        };
        conn.execute(
            "UPDATE students SET nis = ?1, full_name = ?2, class_name = ?3, exam_room = ?4, pin_plain = ?5, is_active = ?6
             WHERE id = ?7",
            params![
                clean_nis,
                req.full_name.trim(),
                req.class_name.trim(),
                req.exam_room.trim(),
                next_pin,
                i64::from(req.is_active),
                id
            ],
        )?;
        let updated = conn.query_row(
            "SELECT id, nis, full_name, class_name, exam_room, is_active, active_session_token, last_login_at, created_at
             FROM students WHERE id = ?1",
            params![id],
            |r| {
                Ok(Student {
                    id: r.get(0)?,
                    nis: r.get(1)?,
                    full_name: r.get(2)?,
                    class_name: r.get(3)?,
                    exam_room: r.get(4)?,
                    is_active: r.get::<_, i64>(5)? != 0,
                    active_session_token: r.get(6)?,
                    last_login_at: r.get(7)?,
                    created_at: r.get(8)?,
                })
            },
        )?;
        return Ok(Json(updated));
    }

    let dup: Option<String> = conn
        .query_row(
            "SELECT id FROM students WHERE LOWER(nis) = LOWER(?1)",
            params![clean_nis],
            |r| r.get(0),
        )
        .optional()?;
    if dup.is_some() {
        return Err(ApiError::bad_request(format!("NIS {clean_nis} sudah terdaftar.")));
    }

    let new_id = Uuid::new_v4().to_string();
    let pin = match req.pin.as_deref().map(str::trim) {
        Some(p) if !p.is_empty() => p.to_string(),
        _ => "123456".to_string(),
    };
    let now = now_iso();
    conn.execute(
        "INSERT INTO students (id, nis, full_name, class_name, exam_room, pin_plain, is_active, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            new_id,
            clean_nis,
            req.full_name.trim(),
            req.class_name.trim(),
            req.exam_room.trim(),
            pin,
            i64::from(req.is_active),
            now
        ],
    )?;

    Ok(Json(Student {
        id: new_id,
        nis: clean_nis,
        full_name: req.full_name.trim().to_string(),
        class_name: req.class_name.trim().to_string(),
        exam_room: req.exam_room.trim().to_string(),
        is_active: req.is_active,
        active_session_token: None,
        last_login_at: None,
        created_at: now,
    }))
}

pub async fn import_students(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ImportStudentsReq>,
) -> Result<Json<Value>, ApiError> {
    let mut conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;

    let tx = conn.transaction()?;
    let mut inserted = 0_i64;
    let mut updated = 0_i64;
    let now = now_iso();

    for r in req.rows {
        let nis = r.nis.trim();
        if nis.is_empty() {
            continue;
        }
        let existing: Option<(String, String)> = tx
            .query_row(
                "SELECT id, pin_plain FROM students WHERE LOWER(nis) = LOWER(?1)",
                params![nis],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;

        if let Some((id, old_pin)) = existing {
            let next_pin = if r.pin.trim().is_empty() {
                old_pin
            } else {
                r.pin.trim().to_string()
            };
            tx.execute(
                "UPDATE students SET full_name = ?1, class_name = ?2, exam_room = ?3, pin_plain = ?4, is_active = ?5 WHERE id = ?6",
                params![
                    r.full_name.trim(),
                    r.class_name.trim(),
                    r.exam_room.trim(),
                    next_pin,
                    i64::from(r.is_active),
                    id
                ],
            )?;
            updated += 1;
        } else {
            let pin = if r.pin.trim().is_empty() {
                "123456".to_string()
            } else {
                r.pin.trim().to_string()
            };
            tx.execute(
                "INSERT INTO students (id, nis, full_name, class_name, exam_room, pin_plain, is_active, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    Uuid::new_v4().to_string(),
                    nis,
                    r.full_name.trim(),
                    r.class_name.trim(),
                    r.exam_room.trim(),
                    pin,
                    i64::from(r.is_active),
                    now
                ],
            )?;
            inserted += 1;
        }
    }

    tx.commit()?;
    Ok(Json(json!({ "inserted": inserted, "updated": updated })))
}

pub async fn delete_student(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(student_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    conn.execute("DELETE FROM students WHERE id = ?1", params![student_id])?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn assign_room(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<AssignRoomReq>,
) -> Result<Json<Value>, ApiError> {
    let mut conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    let tx = conn.transaction()?;
    let mut count = 0_i64;
    let room = req.exam_room.trim();
    for id in req.student_ids {
        count += tx.execute(
            "UPDATE students SET exam_room = ?1 WHERE id = ?2",
            params![room, id],
        )? as i64;
    }
    tx.commit()?;
    Ok(Json(json!({ "count": count })))
}

pub async fn reset_device(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ResetDeviceReq>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let count = if let Some(ref sid) = req.student_id {
        conn.execute(
            "UPDATE students SET active_session_token = NULL WHERE id = ?1 AND active_session_token IS NOT NULL",
            params![sid],
        )?
    } else if let Some(ref cls) = req.class_name {
        conn.execute(
            "UPDATE students SET active_session_token = NULL WHERE class_name = ?1 AND active_session_token IS NOT NULL",
            params![cls],
        )?
    } else if let Some(ref rm) = req.exam_room {
        conn.execute(
            "UPDATE students SET active_session_token = NULL WHERE exam_room = ?1 AND active_session_token IS NOT NULL",
            params![rm],
        )?
    } else {
        conn.execute(
            "UPDATE students SET active_session_token = NULL WHERE active_session_token IS NOT NULL",
            [],
        )?
    };

    Ok(Json(json!({ "count": count })))
}

pub async fn student_cards(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<CardsQuery>,
) -> Result<Json<Vec<StudentCard>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let class_filter = q.class_name.unwrap_or_default();
    let room_filter = q.exam_room.unwrap_or_default();
    let search = q.search.unwrap_or_default().trim().to_lowercase();

    let mut stmt = conn.prepare(
        "SELECT id, nis, full_name, class_name, exam_room, pin_plain, is_active
         FROM students
         ORDER BY class_name ASC, full_name ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(StudentCard {
            id: r.get(0)?,
            nis: r.get(1)?,
            full_name: r.get(2)?,
            class_name: r.get(3)?,
            exam_room: r.get(4)?,
            pin: r.get(5)?,
            is_active: r.get::<_, i64>(6)? != 0,
        })
    })?;

    let mut cards = Vec::new();
    for item in rows {
        let c = item?;
        if !class_filter.is_empty() && c.class_name != class_filter {
            continue;
        }
        if !room_filter.is_empty() && c.exam_room != room_filter {
            continue;
        }
        if !search.is_empty()
            && !c.nis.to_lowercase().contains(&search)
            && !c.full_name.to_lowercase().contains(&search)
        {
            continue;
        }
        cards.push(c);
    }

    Ok(Json(cards))
}

pub async fn list_exams(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<Exam>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let mut stmt = conn.prepare(
        "SELECT id, created_by, title, subject, target_class, description, duration_minutes,
                token, is_token_active, status, shuffle_questions, shuffle_options,
                max_violations, show_result, start_at, end_at, created_at, updated_at,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = exams.id) AS qcount,
                default_question_weight
         FROM exams
         ORDER BY created_at DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Exam {
            id: r.get(0)?,
            created_by: r.get(1)?,
            title: r.get(2)?,
            subject: r.get(3)?,
            target_class: r.get(4)?,
            description: r.get(5)?,
            duration_minutes: r.get(6)?,
            token: r.get(7)?,
            is_token_active: r.get::<_, i64>(8)? != 0,
            status: r.get(9)?,
            shuffle_questions: r.get::<_, i64>(10)? != 0,
            shuffle_options: r.get::<_, i64>(11)? != 0,
            max_violations: r.get(12)?,
            show_result: r.get::<_, i64>(13)? != 0,
            start_at: r.get(14)?,
            end_at: r.get(15)?,
            created_at: r.get(16)?,
            updated_at: r.get(17)?,
            question_count: r.get(18)?,
            default_question_weight: r.get(19)?,
        })
    })?;

    let mut list = Vec::new();
    for item in rows {
        list.push(item?);
    }
    Ok(Json(list))
}

pub async fn upsert_exam(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<UpsertExamReq>,
) -> Result<Json<Exam>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let (actor, _) = require_admin(&conn, &headers)?;
    let now = now_iso();
    let q_weight = req.default_question_weight.unwrap_or(1.0).max(0.1);

    let exam_id = if let Some(ref id) = req.id {
        let count: i64 =
            conn.query_row("SELECT COUNT(*) FROM exams WHERE id = ?1", params![id], |r| r.get(0))?;
        if count == 0 {
            return Err(ApiError::not_found("Ujian tidak ditemukan."));
        }
        conn.execute(
            "UPDATE exams SET
                title = ?1, subject = ?2, target_class = ?3, description = ?4,
                duration_minutes = ?5, token = ?6, is_token_active = ?7, status = ?8,
                shuffle_questions = ?9, shuffle_options = ?10, max_violations = ?11,
                show_result = ?12, start_at = ?13, end_at = ?14,
                default_question_weight = ?15, updated_at = ?16
             WHERE id = ?17",
            params![
                req.title,
                req.subject,
                req.target_class,
                req.description,
                req.duration_minutes,
                req.token,
                i64::from(req.is_token_active),
                req.status,
                i64::from(req.shuffle_questions),
                i64::from(req.shuffle_options),
                req.max_violations,
                i64::from(req.show_result),
                req.start_at,
                req.end_at,
                q_weight,
                now,
                id
            ],
        )?;
        conn.execute(
            "UPDATE questions SET weight = ?1 WHERE exam_id = ?2",
            params![q_weight, id],
        )?;
        id.clone()
    } else {
        let id = Uuid::new_v4().to_string();
        let created_by = req.actor_id.unwrap_or(actor.id);
        conn.execute(
            "INSERT INTO exams (
                id, created_by, title, subject, target_class, description, duration_minutes,
                token, is_token_active, status, shuffle_questions, shuffle_options,
                max_violations, show_result, start_at, end_at, default_question_weight,
                created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
            params![
                id,
                created_by,
                req.title,
                req.subject,
                req.target_class,
                req.description,
                req.duration_minutes,
                req.token,
                i64::from(req.is_token_active),
                req.status,
                i64::from(req.shuffle_questions),
                i64::from(req.shuffle_options),
                req.max_violations,
                i64::from(req.show_result),
                req.start_at,
                req.end_at,
                q_weight,
                now,
                now
            ],
        )?;
        id
    };

    let saved = conn.query_row(
        "SELECT id, created_by, title, subject, target_class, description, duration_minutes,
                token, is_token_active, status, shuffle_questions, shuffle_options,
                max_violations, show_result, start_at, end_at, created_at, updated_at,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = exams.id) AS qcount,
                default_question_weight
         FROM exams WHERE id = ?1",
        params![exam_id],
        |r| {
            Ok(Exam {
                id: r.get(0)?,
                created_by: r.get(1)?,
                title: r.get(2)?,
                subject: r.get(3)?,
                target_class: r.get(4)?,
                description: r.get(5)?,
                duration_minutes: r.get(6)?,
                token: r.get(7)?,
                is_token_active: r.get::<_, i64>(8)? != 0,
                status: r.get(9)?,
                shuffle_questions: r.get::<_, i64>(10)? != 0,
                shuffle_options: r.get::<_, i64>(11)? != 0,
                max_violations: r.get(12)?,
                show_result: r.get::<_, i64>(13)? != 0,
                start_at: r.get(14)?,
                end_at: r.get(15)?,
                created_at: r.get(16)?,
                updated_at: r.get(17)?,
                question_count: r.get(18)?,
                default_question_weight: r.get(19)?,
            })
        },
    )?;

    Ok(Json(saved))
}

pub async fn duplicate_exam(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(exam_id): Path<String>,
) -> Result<Json<Exam>, ApiError> {
    let mut conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let (actor, _) = require_admin(&conn, &headers)?;
    let now = now_iso();

    let src: Option<Exam> = conn
        .query_row(
            "SELECT id, created_by, title, subject, target_class, description, duration_minutes,
                    token, is_token_active, status, shuffle_questions, shuffle_options,
                    max_violations, show_result, start_at, end_at, created_at, updated_at,
                    (SELECT COUNT(*) FROM questions q WHERE q.exam_id = exams.id),
                    default_question_weight
             FROM exams WHERE id = ?1",
            params![exam_id],
            |r| {
                Ok(Exam {
                    id: r.get(0)?,
                    created_by: r.get(1)?,
                    title: r.get(2)?,
                    subject: r.get(3)?,
                    target_class: r.get(4)?,
                    description: r.get(5)?,
                    duration_minutes: r.get(6)?,
                    token: r.get(7)?,
                    is_token_active: r.get::<_, i64>(8)? != 0,
                    status: r.get(9)?,
                    shuffle_questions: r.get::<_, i64>(10)? != 0,
                    shuffle_options: r.get::<_, i64>(11)? != 0,
                    max_violations: r.get(12)?,
                    show_result: r.get::<_, i64>(13)? != 0,
                    start_at: r.get(14)?,
                    end_at: r.get(15)?,
                    created_at: r.get(16)?,
                    updated_at: r.get(17)?,
                    question_count: r.get(18)?,
                    default_question_weight: r.get(19)?,
                })
            },
        )
        .optional()?;

    let src = src.ok_or_else(|| ApiError::not_found("Paket ujian sumber tidak ditemukan."))?;
    let questions = load_exam_questions(&conn, &exam_id)?;
    let new_exam_id = Uuid::new_v4().to_string();
    let charset = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    let new_token: String = (0..6)
        .map(|_| charset[rng.gen_range(0..charset.len())] as char)
        .collect();
    let new_title = format!("{} (Salinan)", src.title);

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO exams (
            id, created_by, title, subject, target_class, description, duration_minutes,
            token, is_token_active, status, shuffle_questions, shuffle_options,
            max_violations, show_result, start_at, end_at, default_question_weight,
            created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'draft', ?10, ?11, ?12, ?13, NULL, NULL, ?14, ?15, ?16)",
        params![
            new_exam_id,
            actor.id,
            new_title,
            src.subject,
            src.target_class,
            src.description,
            src.duration_minutes,
            new_token,
            i64::from(src.is_token_active),
            i64::from(src.shuffle_questions),
            i64::from(src.shuffle_options),
            src.max_violations,
            i64::from(src.show_result),
            src.default_question_weight,
            now,
            now
        ],
    )?;

    for q in &questions {
        tx.execute(
            "INSERT INTO questions (
                id, exam_id, question_type, question_text, question_image_url,
                option_a, option_b, option_c, option_d, option_e,
                option_a_image_url, option_b_image_url, option_c_image_url,
                option_d_image_url, option_e_image_url,
                correct_option, weight, order_index, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
            params![
                Uuid::new_v4().to_string(),
                new_exam_id,
                q.question_type,
                q.question_text,
                q.question_image_url,
                q.option_a,
                q.option_b,
                q.option_c,
                q.option_d,
                q.option_e,
                q.option_a_image_url,
                q.option_b_image_url,
                q.option_c_image_url,
                q.option_d_image_url,
                q.option_e_image_url,
                q.correct_option,
                src.default_question_weight,
                q.order_index,
                now
            ],
        )?;
    }
    tx.commit()?;

    Ok(Json(Exam {
        id: new_exam_id,
        created_by: Some(actor.id),
        title: new_title,
        subject: src.subject,
        target_class: src.target_class,
        description: src.description,
        duration_minutes: src.duration_minutes,
        token: new_token,
        is_token_active: src.is_token_active,
        status: "draft".to_string(),
        shuffle_questions: src.shuffle_questions,
        shuffle_options: src.shuffle_options,
        max_violations: src.max_violations,
        show_result: src.show_result,
        start_at: None,
        end_at: None,
        created_at: now.clone(),
        updated_at: now,
        question_count: questions.len() as i64,
        default_question_weight: src.default_question_weight,
    }))
}

pub async fn delete_exam(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(exam_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    conn.execute("DELETE FROM exams WHERE id = ?1", params![exam_id])?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn list_questions(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(exam_id): Path<String>,
) -> Result<Json<Vec<Question>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;
    Ok(Json(load_exam_questions(&conn, &exam_id)?))
}

pub async fn upsert_question(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<UpsertQuestionReq>,
) -> Result<Json<Question>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;

    let q_id = if let Some(ref id) = req.id {
        let exists: Option<String> = conn
            .query_row("SELECT created_at FROM questions WHERE id = ?1", params![id], |r| r.get(0))
            .optional()?;
        let created_at = exists.ok_or_else(|| ApiError::not_found("Soal tidak ditemukan."))?;
        conn.execute(
            "UPDATE questions SET
                exam_id = ?1, question_type = ?2, question_text = ?3, question_image_url = ?4,
                option_a = ?5, option_b = ?6, option_c = ?7, option_d = ?8, option_e = ?9,
                option_a_image_url = ?10, option_b_image_url = ?11, option_c_image_url = ?12,
                option_d_image_url = ?13, option_e_image_url = ?14,
                correct_option = ?15, weight = ?16, order_index = ?17
             WHERE id = ?18",
            params![
                req.exam_id,
                req.question_type,
                req.question_text,
                req.question_image_url,
                req.option_a,
                req.option_b,
                req.option_c,
                req.option_d,
                req.option_e,
                req.option_a_image_url,
                req.option_b_image_url,
                req.option_c_image_url,
                req.option_d_image_url,
                req.option_e_image_url,
                req.correct_option,
                req.weight,
                req.order_index,
                id
            ],
        )?;
        return Ok(Json(Question {
            id: id.clone(),
            exam_id: req.exam_id,
            question_type: req.question_type,
            question_text: req.question_text,
            question_image_url: req.question_image_url,
            option_a: req.option_a,
            option_b: req.option_b,
            option_c: req.option_c,
            option_d: req.option_d,
            option_e: req.option_e,
            option_a_image_url: req.option_a_image_url,
            option_b_image_url: req.option_b_image_url,
            option_c_image_url: req.option_c_image_url,
            option_d_image_url: req.option_d_image_url,
            option_e_image_url: req.option_e_image_url,
            correct_option: req.correct_option,
            weight: req.weight,
            order_index: req.order_index,
            created_at,
        }));
    } else {
        Uuid::new_v4().to_string()
    };

    let now = now_iso();
    conn.execute(
        "INSERT INTO questions (
            id, exam_id, question_type, question_text, question_image_url,
            option_a, option_b, option_c, option_d, option_e,
            option_a_image_url, option_b_image_url, option_c_image_url,
            option_d_image_url, option_e_image_url,
            correct_option, weight, order_index, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
        params![
            q_id,
            req.exam_id,
            req.question_type,
            req.question_text,
            req.question_image_url,
            req.option_a,
            req.option_b,
            req.option_c,
            req.option_d,
            req.option_e,
            req.option_a_image_url,
            req.option_b_image_url,
            req.option_c_image_url,
            req.option_d_image_url,
            req.option_e_image_url,
            req.correct_option,
            req.weight,
            req.order_index,
            now
        ],
    )?;

    Ok(Json(Question {
        id: q_id,
        exam_id: req.exam_id,
        question_type: req.question_type,
        question_text: req.question_text,
        question_image_url: req.question_image_url,
        option_a: req.option_a,
        option_b: req.option_b,
        option_c: req.option_c,
        option_d: req.option_d,
        option_e: req.option_e,
        option_a_image_url: req.option_a_image_url,
        option_b_image_url: req.option_b_image_url,
        option_c_image_url: req.option_c_image_url,
        option_d_image_url: req.option_d_image_url,
        option_e_image_url: req.option_e_image_url,
        correct_option: req.correct_option,
        weight: req.weight,
        order_index: req.order_index,
        created_at: now,
    }))
}

pub async fn import_questions(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(exam_id): Path<String>,
    Json(req): Json<ImportQuestionsReq>,
) -> Result<Json<Value>, ApiError> {
    let mut conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;

    let existing_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM questions WHERE exam_id = ?1",
        params![exam_id],
        |r| r.get(0),
    )?;
    let now = now_iso();
    let count = req.items.len();

    let tx = conn.transaction()?;
    for (idx, item) in req.items.into_iter().enumerate() {
        let order_index = if item.order_index > 0 {
            item.order_index
        } else {
            existing_count + (idx as i64) + 1
        };
        tx.execute(
            "INSERT INTO questions (
                id, exam_id, question_type, question_text, question_image_url,
                option_a, option_b, option_c, option_d, option_e,
                option_a_image_url, option_b_image_url, option_c_image_url,
                option_d_image_url, option_e_image_url,
                correct_option, weight, order_index, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
            params![
                Uuid::new_v4().to_string(),
                exam_id,
                item.question_type,
                item.question_text,
                item.question_image_url,
                item.option_a,
                item.option_b,
                item.option_c,
                item.option_d,
                item.option_e,
                item.option_a_image_url,
                item.option_b_image_url,
                item.option_c_image_url,
                item.option_d_image_url,
                item.option_e_image_url,
                item.correct_option,
                item.weight,
                order_index,
                now
            ],
        )?;
    }
    tx.commit()?;
    Ok(Json(json!({ "count": count })))
}

pub async fn delete_question(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(question_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    conn.execute("DELETE FROM questions WHERE id = ?1", params![question_id])?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn list_attempts(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<AttemptsQuery>,
) -> Result<Json<PaginatedResult<ExamAttempt>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let mut stmt = conn.prepare(
        "SELECT ea.id, ea.exam_id, ea.student_id, ea.status, ea.answers_json, ea.manual_scores_json,
                ea.shuffle_seed, ea.score, ea.correct_count, ea.total_questions, ea.violation_count,
                ea.started_at, ea.submitted_at,
                s.nis, s.full_name, s.class_name, s.exam_room,
                e.title, e.subject
         FROM exam_attempts ea
         LEFT JOIN students s ON s.id = ea.student_id
         LEFT JOIN exams e ON e.id = ea.exam_id",
    )?;

    let rows = stmt.query_map([], |r| {
        let answers_json: String = r.get(4)?;
        let manual_json: String = r.get(5)?;
        let nis: Option<String> = r.get(13)?;
        let full_name: Option<String> = r.get(14)?;
        let class_name: Option<String> = r.get(15)?;
        let exam_room: Option<String> = r.get(16)?;
        let exam_title: Option<String> = r.get(17)?;
        let exam_subject: Option<String> = r.get(18)?;

        Ok(ExamAttempt {
            id: r.get(0)?,
            exam_id: r.get(1)?,
            student_id: r.get(2)?,
            status: r.get(3)?,
            answers: serde_json::from_str(&answers_json).unwrap_or_default(),
            manual_scores: serde_json::from_str(&manual_json).unwrap_or_default(),
            shuffle_seed: r.get(6)?,
            score: r.get(7)?,
            correct_count: r.get(8)?,
            total_questions: r.get(9)?,
            violation_count: r.get(10)?,
            started_at: r.get(11)?,
            submitted_at: r.get(12)?,
            student: nis.map(|n| AttemptStudentInfo {
                nis: n,
                full_name: full_name.unwrap_or_default(),
                class_name: class_name.unwrap_or_default(),
                exam_room: exam_room.unwrap_or_default(),
            }),
            exam: exam_title.map(|t| AttemptExamInfo {
                title: t,
                subject: exam_subject.unwrap_or_default(),
            }),
        })
    })?;

    let exam_filter = q.exam_id.unwrap_or_default();
    let status_filter = q.status.unwrap_or_default();
    let search = q.search.unwrap_or_default().trim().to_lowercase();
    let sort_by = q.sort_by.unwrap_or_else(|| "submitted_desc".to_string());

    let mut filtered = Vec::new();
    for item in rows {
        let a = item?;
        if !exam_filter.is_empty() && a.exam_id != exam_filter {
            continue;
        }
        if !status_filter.is_empty() && a.status != status_filter {
            continue;
        }
        if !search.is_empty() {
            let match_stu = a
                .student
                .as_ref()
                .map(|s| {
                    s.nis.to_lowercase().contains(&search)
                        || s.full_name.to_lowercase().contains(&search)
                })
                .unwrap_or(false);
            if !match_stu {
                continue;
            }
        }
        filtered.push(a);
    }

    filtered.sort_by(|a, b| {
        let ta = a.submitted_at.as_deref().unwrap_or(&a.started_at);
        let tb = b.submitted_at.as_deref().unwrap_or(&b.started_at);
        let time_cmp = tb.cmp(ta);
        match sort_by.as_str() {
            "score_desc" => b
                .score
                .partial_cmp(&a.score)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(time_cmp),
            "score_asc" => a
                .score
                .partial_cmp(&b.score)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(time_cmp),
            "violations_desc" => b.violation_count.cmp(&a.violation_count).then(time_cmp),
            _ => time_cmp,
        }
    });

    let total = filtered.len() as i64;
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(20).clamp(1, 200);
    let start = ((page - 1) * page_size) as usize;
    let data = if start < filtered.len() {
        let end = (start + page_size as usize).min(filtered.len());
        filtered[start..end].to_vec()
    } else {
        Vec::new()
    };

    Ok(Json(PaginatedResult {
        data,
        total,
        page,
        page_size,
    }))
}

pub async fn delete_attempt(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(attempt_id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    conn.execute("DELETE FROM exam_attempts WHERE id = ?1", params![attempt_id])?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn reopen_attempt(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(attempt_id): Path<String>,
    Json(req): Json<ReopenAttemptReq>,
) -> Result<Json<Value>, ApiError> {
    let payload: Value = {
        let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
        require_staff(&conn, &headers, None)?;

        let row: Option<(String, String, String, i64)> = conn
            .query_row(
                "SELECT ea.exam_id, ea.student_id, ea.started_at, e.duration_minutes
                 FROM exam_attempts ea
                 JOIN exams e ON e.id = ea.exam_id
                 WHERE ea.id = ?1",
                params![attempt_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?;

        let (exam_id, student_id, cur_started, duration_minutes) =
            row.ok_or_else(|| ApiError::not_found("Data pengerjaan ujian tidak ditemukan."))?;

        let extra = req.extra_minutes.unwrap_or(0).clamp(0, 180);
        let now = Utc::now();
        let now_ms = now.timestamp_millis();

        let new_started_at = if extra > 0 && duration_minutes > 0 {
            let cur_ms = DateTime::parse_from_rfc3339(&cur_started)
                .map(|d| d.timestamp_millis())
                .unwrap_or(now_ms);
            let shifted = cur_ms + extra * 60_000;
            let min_start = now_ms - ((duration_minutes - extra).max(0) * 60_000);
            let clamped = shifted.max(min_start).min(now_ms);
            DateTime::<Utc>::from_timestamp_millis(clamped)
                .unwrap_or(now)
                .to_rfc3339()
        } else {
            cur_started
        };

        conn.execute(
            "UPDATE exam_attempts
             SET status = 'in_progress', submitted_at = NULL, violation_count = 0, started_at = ?1
             WHERE id = ?2",
            params![new_started_at, attempt_id],
        )?;

        let details = if extra > 0 {
            format!("Sesi dibuka kembali oleh Staf (+{extra} menit)")
        } else {
            "Sesi dibuka kembali oleh Staf".to_string()
        };

        conn.execute(
            "INSERT INTO violations (id, attempt_id, exam_id, student_id, violation_type, details, created_at)
             VALUES (?1, ?2, ?3, ?4, 'PROCTOR_REOPEN', ?5, ?6)",
            params![
                Uuid::new_v4().to_string(),
                attempt_id,
                exam_id,
                student_id,
                details,
                now_iso()
            ],
        )?;

        json!({
            "id": attempt_id,
            "status": "in_progress",
            "started_at": new_started_at,
            "extra_minutes": extra
        })
    };

    let _ = state.violation_tx.send(());
    Ok(Json(payload))
}

pub async fn grade_essay(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(attempt_id): Path<String>,
    Json(req): Json<GradeEssayReq>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;

    let row: Option<(String, String)> = conn
        .query_row(
            "SELECT exam_id, answers_json FROM exam_attempts WHERE id = ?1",
            params![attempt_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    let (exam_id, answers_json) =
        row.ok_or_else(|| ApiError::not_found("Data pengerjaan tidak ditemukan."))?;
    let answers: HashMap<String, String> = serde_json::from_str(&answers_json).unwrap_or_default();
    let exam_questions = load_exam_questions(&conn, &exam_id)?;
    let graded = grade_attempt(&exam_questions, &answers, &req.manual_scores, true);

    let manual_json =
        serde_json::to_string(&req.manual_scores).unwrap_or_else(|_| "{}".to_string());
    conn.execute(
        "UPDATE exam_attempts SET manual_scores_json = ?1, score = ?2, correct_count = ?3, total_questions = ?4 WHERE id = ?5",
        params![
            manual_json,
            graded.score,
            graded.correct_count,
            graded.total_questions,
            attempt_id
        ],
    )?;

    Ok(Json(json!({
        "score": graded.score,
        "correct_count": graded.correct_count,
        "total_questions": graded.total_questions
    })))
}

pub async fn item_analysis(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(exam_id): Path<String>,
) -> Result<Json<ItemAnalysisResult>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let questions = load_exam_questions(&conn, &exam_id)?;
    let mut stmt = conn.prepare(
        "SELECT answers_json, manual_scores_json FROM exam_attempts WHERE exam_id = ?1 AND status != 'in_progress'",
    )?;
    let attempts_rows = stmt.query_map(params![exam_id], |r| {
        let a_str: String = r.get(0)?;
        let m_str: String = r.get(1)?;
        let a: HashMap<String, String> = serde_json::from_str(&a_str).unwrap_or_default();
        let m: HashMap<String, f64> = serde_json::from_str(&m_str).unwrap_or_default();
        Ok((a, m))
    })?;

    let mut finished = Vec::new();
    for row in attempts_rows {
        finished.push(row?);
    }
    let total_attempts = finished.len() as i64;

    let items = questions
        .into_iter()
        .map(|q| {
            let mut answered_count = 0_i64;
            let mut correct_count = 0_i64;
            let mut counts = OptionCounts {
                a: 0,
                b: 0,
                c: 0,
                d: 0,
                e: 0,
            };

            for (ans_map, manual_map) in &finished {
                let raw_ans = ans_map.get(&q.id).map(|s| s.trim()).unwrap_or("");
                if !raw_ans.is_empty() {
                    answered_count += 1;
                }
                for part in raw_ans.split(',') {
                    match part.trim().to_uppercase().as_str() {
                        "A" => counts.a += 1,
                        "B" => counts.b += 1,
                        "C" => counts.c += 1,
                        "D" => counts.d += 1,
                        "E" => counts.e += 1,
                        _ => {}
                    }
                }

                match q.question_type.as_str() {
                    "single_choice" => {
                        if !raw_ans.is_empty()
                            && raw_ans.to_uppercase() == q.correct_option.trim().to_uppercase()
                        {
                            correct_count += 1;
                        }
                    }
                    "short_answer" => {
                        if !raw_ans.is_empty()
                            && raw_ans.to_lowercase() == q.correct_option.trim().to_lowercase()
                        {
                            correct_count += 1;
                        }
                    }
                    "multiple_choice" => {
                        let stu = normalize_multi_choice(raw_ans);
                        let key = normalize_multi_choice(&q.correct_option);
                        if !stu.is_empty() && stu == key {
                            correct_count += 1;
                        }
                    }
                    _ => {
                        let manual = manual_map.get(&q.id).copied().unwrap_or(0.0);
                        if manual >= q.weight && q.weight > 0.0 {
                            correct_count += 1;
                        }
                    }
                }
            }

            ItemAnalysisRow {
                question_id: q.id,
                order_index: q.order_index,
                question_type: q.question_type,
                question_text: q.question_text,
                correct_option: q.correct_option,
                weight: q.weight,
                total_attempts,
                answered_count,
                correct_count,
                option_counts: counts,
            }
        })
        .collect();

    Ok(Json(ItemAnalysisResult {
        exam_id,
        total_attempts,
        items,
    }))
}

pub async fn list_violations(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<ViolationsQuery>,
) -> Result<Json<PaginatedResult<Violation>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_staff(&conn, &headers, None)?;

    let mut stmt = conn.prepare(
        "SELECT v.id, v.attempt_id, v.exam_id, v.student_id, v.violation_type, v.details, v.created_at,
                COALESCE(s.full_name, 'Siswa'), COALESCE(s.nis, '-'), COALESCE(s.class_name, '-'),
                COALESCE(e.title, '-')
         FROM violations v
         LEFT JOIN students s ON s.id = v.student_id
         LEFT JOIN exams e ON e.id = v.exam_id
         ORDER BY v.created_at DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Violation {
            id: r.get(0)?,
            attempt_id: r.get(1)?,
            exam_id: r.get(2)?,
            student_id: r.get(3)?,
            violation_type: r.get(4)?,
            details: r.get(5)?,
            created_at: r.get(6)?,
            student_name: Some(r.get(7)?),
            nis: Some(r.get(8)?),
            class_name: Some(r.get(9)?),
            exam_title: Some(r.get(10)?),
        })
    })?;

    let exam_filter = q.exam_id.unwrap_or_default();
    let type_filter = q.violation_type.unwrap_or_default();

    let mut filtered = Vec::new();
    for item in rows {
        let v = item?;
        if !exam_filter.is_empty() && v.exam_id != exam_filter {
            continue;
        }
        if !type_filter.is_empty() && v.violation_type != type_filter {
            continue;
        }
        filtered.push(v);
    }

    let total = filtered.len() as i64;
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(20).clamp(1, 200);
    let start = ((page - 1) * page_size) as usize;
    let data = if start < filtered.len() {
        let end = (start + page_size as usize).min(filtered.len());
        filtered[start..end].to_vec()
    } else {
        Vec::new()
    };

    Ok(Json(PaginatedResult {
        data,
        total,
        page,
        page_size,
    }))
}

pub async fn clear_violations(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    conn.execute("DELETE FROM violations", [])?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn violations_stream(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<StreamTokenQuery>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, ApiError> {
    {
        let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
        require_staff(&conn, &headers, q.token.as_deref())?;
    }

    let rx = state.violation_tx.subscribe();
    let stream = BroadcastStream::new(rx).filter_map(|res| match res {
        Ok(()) => Some(Ok(Event::default().event("violation").data("1"))),
        Err(_) => None,
    });

    Ok(Sse::new(stream).keep_alive(KeepAlive::new().interval(Duration::from_secs(20))))
}

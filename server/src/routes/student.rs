use crate::{
    auth::assert_student_session,
    db::{load_school_settings, now_iso},
    grading::{grade_attempt, matches_target_class},
    models::{
        ApiError, Exam, StartAttemptBrief, StartExamBrief, StartExamPayload, StartSettingsBrief,
        StudentExamAttemptSummary, StudentExamListItem, StudentQuestion, StudentSession,
        SubmitExamResult,
    },
    routes::{load_exam_questions, AppState},
};
use axum::{extract::State, Json};
use chrono::{DateTime, Duration, Utc};
use rand::Rng;
use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Deserialize)]
pub struct StudentLoginReq {
    pub nis: String,
    pub pin: String,
    pub device_token: Option<String>,
}

#[derive(Deserialize)]
pub struct StudentSessionReq {
    pub student_id: String,
    pub session_token: String,
}

#[derive(Deserialize)]
pub struct StartExamReq {
    pub student_id: String,
    pub session_token: String,
    pub exam_id: String,
    pub token: Option<String>,
}

#[derive(Deserialize)]
pub struct SaveAnswerReq {
    pub attempt_id: String,
    pub student_id: String,
    pub session_token: String,
    pub answers: HashMap<String, String>,
}

#[derive(Deserialize)]
pub struct SubmitAttemptReq {
    pub attempt_id: String,
    pub student_id: String,
    pub session_token: String,
    pub answers: Option<HashMap<String, String>>,
    pub status: Option<String>,
}

#[derive(Deserialize)]
pub struct LogViolationReq {
    pub attempt_id: String,
    pub student_id: String,
    pub session_token: String,
    pub violation_type: String,
    pub details: String,
    pub latest_answers: Option<HashMap<String, String>>,
}

fn parse_rfc3339_ms(raw: &str) -> Option<i64> {
    DateTime::parse_from_rfc3339(raw)
        .ok()
        .map(|dt| dt.timestamp_millis())
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<StudentLoginReq>,
) -> Result<Json<StudentSession>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let clean_nis = req.nis.trim().to_lowercase();
    let clean_pin = req.pin.trim();

    let row: Option<(String, String, String, String, String, Option<String>)> = conn
        .query_row(
            "SELECT id, nis, full_name, class_name, exam_room, active_session_token
             FROM students
             WHERE LOWER(TRIM(nis)) = ?1 AND pin_plain = ?2 AND is_active = 1",
            params![clean_nis, clean_pin],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
        )
        .optional()?;

    let (id, nis, full_name, class_name, exam_room, active_tok) = row.ok_or_else(|| {
        ApiError::unauthorized("NIS atau PIN salah, atau akun dinonaktifkan.")
    })?;

    let session_token = match active_tok {
        Some(existing) if !existing.is_empty() => {
            if req.device_token.as_deref() == Some(existing.as_str()) {
                existing
            } else {
                return Err(ApiError::forbidden(
                    "Akun ini sedang aktif di perangkat lain. Hubungi pengawas/admin untuk reset perangkat.",
                ));
            }
        }
        _ => {
            let tok = Uuid::new_v4().to_string();
            conn.execute(
                "UPDATE students SET active_session_token = ?1, last_login_at = ?2 WHERE id = ?3",
                params![tok, now_iso(), id],
            )?;
            tok
        }
    };

    Ok(Json(StudentSession {
        id,
        nis,
        full_name,
        class_name,
        exam_room,
        session_token,
    }))
}

pub async fn logout(
    State(state): State<AppState>,
    Json(req): Json<StudentSessionReq>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let changed = conn.execute(
        "UPDATE students SET active_session_token = NULL WHERE id = ?1 AND active_session_token = ?2",
        params![req.student_id, req.session_token],
    )?;
    Ok(Json(json!({ "ok": changed > 0 })))
}

fn load_exam_row(conn: &rusqlite::Connection, exam_id: &str) -> Result<Option<Exam>, rusqlite::Error> {
    conn.query_row(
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
    )
    .optional()
}

pub async fn list_exams(
    State(state): State<AppState>,
    Json(req): Json<StudentSessionReq>,
) -> Result<Json<Vec<StudentExamListItem>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let student = assert_student_session(&conn, &req.student_id, &req.session_token)?;
    let now_ms = Utc::now().timestamp_millis();

    let mut stmt = conn.prepare(
        "SELECT id, created_by, title, subject, target_class, description, duration_minutes,
                token, is_token_active, status, shuffle_questions, shuffle_options,
                max_violations, show_result, start_at, end_at, created_at, updated_at,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = exams.id) AS qcount,
                default_question_weight
         FROM exams
         WHERE status = 'active'
         ORDER BY created_at DESC",
    )?;
    let exams = stmt.query_map([], |r| {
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
    for item in exams {
        let e = item?;
        if let Some(ref sa) = e.start_at {
            if let Some(ms) = parse_rfc3339_ms(sa) {
                if now_ms < ms {
                    continue;
                }
            }
        }
        if let Some(ref ea) = e.end_at {
            if let Some(ms) = parse_rfc3339_ms(ea) {
                if now_ms > ms {
                    continue;
                }
            }
        }
        if !matches_target_class(&e.target_class, &student.class_name) {
            continue;
        }

        let attempt: Option<StudentExamAttemptSummary> = conn
            .query_row(
                "SELECT id, status, score, correct_count, total_questions, violation_count, started_at, submitted_at
                 FROM exam_attempts WHERE exam_id = ?1 AND student_id = ?2",
                params![e.id, student.id],
                |r| {
                    let show = e.show_result;
                    let score: f64 = r.get(2)?;
                    let correct: i64 = r.get(3)?;
                    Ok(StudentExamAttemptSummary {
                        id: r.get(0)?,
                        status: r.get(1)?,
                        score: if show { Some(score) } else { None },
                        correct_count: if show { Some(correct) } else { None },
                        total_questions: r.get(4)?,
                        violation_count: r.get(5)?,
                        started_at: r.get(6)?,
                        submitted_at: r.get(7)?,
                    })
                },
            )
            .optional()?;

        list.push(StudentExamListItem {
            id: e.id,
            title: e.title,
            subject: e.subject,
            target_class: e.target_class,
            description: e.description,
            duration_minutes: e.duration_minutes,
            is_token_active: e.is_token_active,
            status: e.status,
            max_violations: e.max_violations,
            show_result: e.show_result,
            start_at: e.start_at,
            end_at: e.end_at,
            question_count: e.question_count,
            attempt,
        });
    }

    Ok(Json(list))
}

pub async fn start_or_resume_exam(
    State(state): State<AppState>,
    Json(req): Json<StartExamReq>,
) -> Result<Json<StartExamPayload>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let student = assert_student_session(&conn, &req.student_id, &req.session_token)?;

    let exam = load_exam_row(&conn, &req.exam_id)?
        .ok_or_else(|| ApiError::not_found("Ujian tidak ditemukan."))?;

    if exam.status != "active" {
        return Err(ApiError::bad_request("Ujian saat ini tidak aktif."));
    }

    let now_ms = Utc::now().timestamp_millis();
    if let Some(ref sa) = exam.start_at {
        if let Some(ms) = parse_rfc3339_ms(sa) {
            if now_ms < ms {
                return Err(ApiError::bad_request("Ujian belum dimulai sesuai jadwal."));
            }
        }
    }
    if let Some(ref ea) = exam.end_at {
        if let Some(ms) = parse_rfc3339_ms(ea) {
            if now_ms > ms {
                return Err(ApiError::bad_request("Waktu jadwal ujian sudah berakhir."));
            }
        }
    }
    if !matches_target_class(&exam.target_class, &student.class_name) {
        return Err(ApiError::forbidden("Ujian ini tidak ditujukan untuk kelas Anda."));
    }

    let existing: Option<(String, String, String, i64, i64, String)> = conn
        .query_row(
            "SELECT id, status, answers_json, violation_count, shuffle_seed, started_at
             FROM exam_attempts WHERE exam_id = ?1 AND student_id = ?2",
            params![exam.id, student.id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
        )
        .optional()?;

    let attempt_brief = match existing {
        Some((id, status, answers_json, violation_count, shuffle_seed, started_at)) => {
            if status != "in_progress" {
                return Err(ApiError::bad_request(
                    "Anda sudah menyelesaikan atau terkunci pada ujian ini.",
                ));
            }
            let answers: HashMap<String, String> =
                serde_json::from_str(&answers_json).unwrap_or_default();
            StartAttemptBrief {
                id,
                status,
                answers,
                violation_count,
                shuffle_seed,
                started_at,
            }
        }
        None => {
            if exam.is_token_active {
                let provided = req.token.as_deref().unwrap_or("").trim().to_uppercase();
                if provided.is_empty() || provided != exam.token.trim().to_uppercase() {
                    return Err(ApiError::bad_request(
                        "Token ujian salah! Periksa kembali token dari pengawas/admin.",
                    ));
                }
            }
            let att_id = Uuid::new_v4().to_string();
            let seed: i64 = rand::thread_rng().gen_range(1..2_147_483_647);
            let started_at = now_iso();
            conn.execute(
                "INSERT INTO exam_attempts (id, exam_id, student_id, status, answers_json, manual_scores_json, shuffle_seed, started_at)
                 VALUES (?1, ?2, ?3, 'in_progress', '{}', '{}', ?4, ?5)",
                params![att_id, exam.id, student.id, seed, started_at],
            )?;
            StartAttemptBrief {
                id: att_id,
                status: "in_progress".to_string(),
                answers: HashMap::new(),
                violation_count: 0,
                shuffle_seed: seed,
                started_at,
            }
        }
    };

    let questions: Vec<StudentQuestion> = load_exam_questions(&conn, &exam.id)?
        .into_iter()
        .map(StudentQuestion::from)
        .collect();
    let settings = load_school_settings(&conn)?;

    Ok(Json(StartExamPayload {
        server_now: now_iso(),
        attempt: attempt_brief,
        exam: StartExamBrief {
            id: exam.id,
            title: exam.title,
            subject: exam.subject,
            duration_minutes: exam.duration_minutes,
            shuffle_questions: exam.shuffle_questions,
            shuffle_options: exam.shuffle_options,
            max_violations: exam.max_violations,
            show_result: exam.show_result,
        },
        settings: StartSettingsBrief {
            anti_cheat_enabled: settings.anti_cheat_enabled,
            require_fullscreen: settings.anti_cheat_enabled && settings.require_fullscreen,
            detect_tab_switch: settings.anti_cheat_enabled && settings.detect_tab_switch,
            block_copy_paste: settings.anti_cheat_enabled && settings.block_copy_paste,
        },
        questions,
    }))
}

pub async fn save_answer(
    State(state): State<AppState>,
    Json(req): Json<SaveAnswerReq>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let student = assert_student_session(&conn, &req.student_id, &req.session_token)?;

    let row: Option<(String, String, i64)> = conn
        .query_row(
            "SELECT ea.status, ea.started_at, e.duration_minutes
             FROM exam_attempts ea
             JOIN exams e ON e.id = ea.exam_id
             WHERE ea.id = ?1 AND ea.student_id = ?2",
            params![req.attempt_id, student.id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;

    let (status, started_at, duration_minutes) =
        row.ok_or_else(|| ApiError::not_found("Sesi ujian tidak ditemukan."))?;

    if status != "in_progress" {
        return Err(ApiError::bad_request("Ujian sudah dikumpulkan atau dikunci."));
    }

    if duration_minutes > 0 {
        if let Some(start_ms) = parse_rfc3339_ms(&started_at) {
            let deadline_ms = start_ms + (duration_minutes + 1) * 60_000;
            if Utc::now().timestamp_millis() > deadline_ms {
                return Err(ApiError::bad_request(
                    "TIME_EXPIRED: Batas waktu pengerjaan ujian telah berakhir.",
                ));
            }
        }
    }

    let answers_json = serde_json::to_string(&req.answers).unwrap_or_else(|_| "{}".to_string());
    conn.execute(
        "UPDATE exam_attempts SET answers_json = ?1 WHERE id = ?2",
        params![answers_json, req.attempt_id],
    )?;

    Ok(Json(json!({ "saved": true, "server_now": now_iso() })))
}

pub async fn submit_attempt(
    State(state): State<AppState>,
    Json(req): Json<SubmitAttemptReq>,
) -> Result<Json<SubmitExamResult>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let student = assert_student_session(&conn, &req.student_id, &req.session_token)?;

    let row: Option<(String, String, String, String, f64, i64, i64, i64, i64)> = conn
        .query_row(
            "SELECT ea.exam_id, ea.status, ea.answers_json, ea.started_at,
                    ea.score, ea.correct_count, ea.total_questions,
                    e.duration_minutes, e.show_result
             FROM exam_attempts ea
             JOIN exams e ON e.id = ea.exam_id
             WHERE ea.id = ?1 AND ea.student_id = ?2",
            params![req.attempt_id, student.id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                    r.get(8)?,
                ))
            },
        )
        .optional()?;

    let (
        exam_id,
        status,
        saved_answers_json,
        started_at,
        existing_score,
        existing_correct,
        existing_total,
        duration_minutes,
        show_result_int,
    ) = row.ok_or_else(|| ApiError::not_found("Sesi ujian tidak ditemukan."))?;

    let show_result = show_result_int != 0;

    if status != "in_progress" {
        return Ok(Json(SubmitExamResult {
            status,
            score: if show_result { Some(existing_score) } else { None },
            correct_count: if show_result { Some(existing_correct) } else { None },
            total_questions: existing_total,
            show_result,
            expired_fallback: false,
        }));
    }

    let is_expired = if duration_minutes > 0 {
        if let Some(start_ms) = parse_rfc3339_ms(&started_at) {
            Utc::now().timestamp_millis() > start_ms + (duration_minutes + 2) * 60_000
        } else {
            false
        }
    } else {
        false
    };

    let saved_answers: HashMap<String, String> =
        serde_json::from_str(&saved_answers_json).unwrap_or_default();
    let final_answers = if is_expired {
        saved_answers
    } else {
        req.answers.unwrap_or(saved_answers)
    };

    let exam_questions = load_exam_questions(&conn, &exam_id)?;
    let graded = grade_attempt(&exam_questions, &final_answers, &HashMap::new(), false);

    let next_status = if req.status.as_deref() == Some("disqualified") {
        "disqualified"
    } else {
        "submitted"
    };
    let answers_json = serde_json::to_string(&final_answers).unwrap_or_else(|_| "{}".to_string());
    let submitted_at = now_iso();

    conn.execute(
        "UPDATE exam_attempts
         SET answers_json = ?1, status = ?2, score = ?3, correct_count = ?4,
             total_questions = ?5, submitted_at = ?6
         WHERE id = ?7",
        params![
            answers_json,
            next_status,
            graded.score,
            graded.correct_count,
            graded.total_questions,
            submitted_at,
            req.attempt_id
        ],
    )?;

    Ok(Json(SubmitExamResult {
        status: next_status.to_string(),
        score: if show_result { Some(graded.score) } else { None },
        correct_count: if show_result {
            Some(graded.correct_count)
        } else {
            None
        },
        total_questions: graded.total_questions,
        show_result,
        expired_fallback: is_expired,
    }))
}

pub async fn log_violation(
    State(state): State<AppState>,
    Json(req): Json<LogViolationReq>,
) -> Result<Json<Value>, ApiError> {
    let should_broadcast;
    let payload: Value = {
        let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
        let student = assert_student_session(&conn, &req.student_id, &req.session_token)?;

        let row: Option<(String, String, String, i64, i64)> = conn
            .query_row(
                "SELECT ea.exam_id, ea.status, ea.answers_json, ea.violation_count, e.max_violations
                 FROM exam_attempts ea
                 JOIN exams e ON e.id = ea.exam_id
                 WHERE ea.id = ?1 AND ea.student_id = ?2",
                params![req.attempt_id, student.id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .optional()?;

        let Some((exam_id, status, saved_answers_json, cur_vio, max_violations)) = row else {
            return Ok(Json(json!({ "ignored": true })));
        };

        if status != "in_progress" {
            return Ok(Json(json!({ "ignored": true })));
        }

        conn.execute(
            "INSERT INTO violations (id, attempt_id, exam_id, student_id, violation_type, details, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                Uuid::new_v4().to_string(),
                req.attempt_id,
                exam_id,
                student.id,
                req.violation_type,
                req.details,
                now_iso()
            ],
        )?;

        let next_vio = cur_vio + 1;
        let auto_submitted = next_vio >= max_violations;

        if auto_submitted {
            let saved_answers: HashMap<String, String> =
                serde_json::from_str(&saved_answers_json).unwrap_or_default();
            let final_answers = req.latest_answers.unwrap_or(saved_answers);
            let exam_questions = load_exam_questions(&conn, &exam_id)?;
            let graded = grade_attempt(&exam_questions, &final_answers, &HashMap::new(), false);
            let answers_json =
                serde_json::to_string(&final_answers).unwrap_or_else(|_| "{}".to_string());

            conn.execute(
                "UPDATE exam_attempts
                 SET violation_count = ?1, answers_json = ?2, status = 'disqualified',
                     score = ?3, correct_count = ?4, total_questions = ?5, submitted_at = ?6
                 WHERE id = ?7",
                params![
                    next_vio,
                    answers_json,
                    graded.score,
                    graded.correct_count,
                    graded.total_questions,
                    now_iso(),
                    req.attempt_id
                ],
            )?;
        } else {
            conn.execute(
                "UPDATE exam_attempts SET violation_count = ?1 WHERE id = ?2",
                params![next_vio, req.attempt_id],
            )?;
        }

        should_broadcast = true;
        json!({
            "violation_count": next_vio,
            "max_violations": max_violations,
            "auto_submitted": auto_submitted
        })
    };

    if should_broadcast {
        let _ = state.violation_tx.send(());
    }

    Ok(Json(payload))
}

#[allow(dead_code)]
fn _unused_duration_check(_d: Duration) {}

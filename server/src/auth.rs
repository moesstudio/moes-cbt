use crate::models::{ApiError, StaffProfile};
use axum::http::HeaderMap;
use rusqlite::{params, Connection, OptionalExtension};

pub fn extract_bearer_token(headers: &HeaderMap, query_token: Option<&str>) -> Option<String> {
    if let Some(val) = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
    {
        let trimmed = val.trim();
        if let Some(rest) = trimmed
            .strip_prefix("Bearer ")
            .or_else(|| trimmed.strip_prefix("bearer "))
        {
            let t = rest.trim();
            if !t.is_empty() {
                return Some(t.to_string());
            }
        }
    }
    if let Some(t) = query_token {
        let trimmed = t.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    None
}

pub fn require_staff(
    conn: &Connection,
    headers: &HeaderMap,
    query_token: Option<&str>,
) -> Result<(StaffProfile, String), ApiError> {
    let token = extract_bearer_token(headers, query_token)
        .ok_or_else(|| ApiError::unauthorized("Sesi staf tidak ditemukan. Silakan login kembali."))?;

    let profile: Option<StaffProfile> = conn
        .query_row(
            "SELECT sp.id, sp.username, sp.email, sp.full_name, sp.role, sp.is_active, sp.created_at
             FROM staff_sessions ss
             JOIN staff_profiles sp ON sp.id = ss.staff_id
             WHERE ss.token = ?1",
            params![token],
            |r| {
                Ok(StaffProfile {
                    id: r.get(0)?,
                    username: r.get(1)?,
                    email: r.get(2)?,
                    full_name: r.get(3)?,
                    role: r.get(4)?,
                    is_active: r.get::<_, i64>(5)? != 0,
                    created_at: r.get(6)?,
                })
            },
        )
        .optional()?;

    let profile = profile.ok_or_else(|| {
        ApiError::unauthorized("Sesi staf tidak valid atau sudah berakhir.")
    })?;

    if !profile.is_active {
        return Err(ApiError::forbidden("Akun staf ini sedang dinonaktifkan."));
    }

    Ok((profile, token))
}

pub fn require_admin(
    conn: &Connection,
    headers: &HeaderMap,
) -> Result<(StaffProfile, String), ApiError> {
    let (profile, token) = require_staff(conn, headers, None)?;
    if profile.role != "admin" {
        return Err(ApiError::forbidden(
            "Akses ditolak: hanya Administrator Utama yang dapat melakukan aksi ini.",
        ));
    }
    Ok((profile, token))
}

pub struct StudentRecord {
    pub id: String,
    pub class_name: String,
}

pub fn assert_student_session(
    conn: &Connection,
    student_id: &str,
    session_token: &str,
) -> Result<StudentRecord, ApiError> {
    let row: Option<(String, String, i64, Option<String>)> = conn
        .query_row(
            "SELECT id, class_name, is_active, active_session_token FROM students WHERE id = ?1",
            params![student_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()?;

    let (id, class_name, is_active, active_session_token) = row.ok_or_else(|| {
        ApiError::unauthorized("SESSION_INVALID: Akun siswa tidak ditemukan atau dinonaktifkan.")
    })?;

    if is_active == 0 {
        return Err(ApiError::unauthorized(
            "SESSION_INVALID: Akun siswa tidak ditemukan atau dinonaktifkan.",
        ));
    }

    if session_token.is_empty()
        || active_session_token.as_deref() != Some(session_token)
    {
        return Err(ApiError::unauthorized(
            "SESSION_INVALID: Sesi perangkat tidak valid atau telah direset oleh admin.",
        ));
    }

    Ok(StudentRecord { id, class_name })
}

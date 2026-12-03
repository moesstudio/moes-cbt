use crate::{
    auth::{extract_bearer_token, require_admin, require_staff},
    db::now_iso,
    models::{ApiError, StaffProfile, StaffSession},
    routes::AppState,
};
use axum::{
    extract::{Path, State},
    http::HeaderMap,
    Json,
};
use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Deserialize)]
pub struct StaffLoginReq {
    pub email: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct ChangePasswordReq {
    pub new_password: String,
}

#[derive(Deserialize)]
pub struct ToggleActiveReq {
    pub is_active: bool,
    pub actor_id: Option<String>,
}

#[derive(Deserialize)]
pub struct UpdateRoleReq {
    pub role: String,
    pub actor_id: Option<String>,
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<StaffLoginReq>,
) -> Result<Json<StaffSession>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let clean = req.email.trim().to_lowercase();

    let row: Option<(StaffProfile, String)> = conn
        .query_row(
            "SELECT id, username, email, full_name, role, is_active, created_at, password_hash
             FROM staff_profiles
             WHERE LOWER(email) = ?1 OR LOWER(username) = ?1",
            params![clean],
            |r| {
                let profile = StaffProfile {
                    id: r.get(0)?,
                    username: r.get(1)?,
                    email: r.get(2)?,
                    full_name: r.get(3)?,
                    role: r.get(4)?,
                    is_active: r.get::<_, i64>(5)? != 0,
                    created_at: r.get(6)?,
                };
                let hash: String = r.get(7)?;
                Ok((profile, hash))
            },
        )
        .optional()?;

    let (profile, hash) = row.ok_or_else(|| {
        ApiError::unauthorized("Email/username atau kata sandi salah.")
    })?;

    if !profile.is_active {
        return Err(ApiError::forbidden("Akun staf ini sedang dinonaktifkan."));
    }

    let valid = bcrypt::verify(&req.password, &hash).unwrap_or(false);
    if !valid {
        return Err(ApiError::unauthorized("Email/username atau kata sandi salah."));
    }

    let token = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO staff_sessions (token, staff_id, created_at) VALUES (?1, ?2, ?3)",
        params![token, profile.id, now_iso()],
    )?;

    Ok(Json(StaffSession {
        user: profile,
        access_token: token,
    }))
}

pub async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<StaffSession>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let (user, access_token) = require_staff(&conn, &headers, None)?;
    Ok(Json(StaffSession { user, access_token }))
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    if let Some(tok) = extract_bearer_token(&headers, None) {
        conn.execute("DELETE FROM staff_sessions WHERE token = ?1", params![tok])?;
    }
    Ok(Json(json!({ "ok": true })))
}

pub async fn change_password(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ChangePasswordReq>,
) -> Result<Json<Value>, ApiError> {
    if req.new_password.len() < 6 {
        return Err(ApiError::bad_request("Kata sandi minimal 6 karakter."));
    }
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let (user, _) = require_staff(&conn, &headers, None)?;
    let hash = bcrypt::hash(&req.new_password, bcrypt::DEFAULT_COST)
        .map_err(|e| ApiError::internal(format!("Gagal hash password: {e}")))?;
    conn.execute(
        "UPDATE staff_profiles SET password_hash = ?1 WHERE id = ?2",
        params![hash, user.id],
    )?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn list_staff(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<StaffProfile>>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    require_admin(&conn, &headers)?;
    let mut stmt = conn.prepare(
        "SELECT id, username, email, full_name, role, is_active, created_at
         FROM staff_profiles
         ORDER BY created_at ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(StaffProfile {
            id: r.get(0)?,
            username: r.get(1)?,
            email: r.get(2)?,
            full_name: r.get(3)?,
            role: r.get(4)?,
            is_active: r.get::<_, i64>(5)? != 0,
            created_at: r.get(6)?,
        })
    })?;
    let mut list = Vec::new();
    for item in rows {
        list.push(item?);
    }
    Ok(Json(list))
}

pub async fn toggle_active(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(staff_id): Path<String>,
    Json(req): Json<ToggleActiveReq>,
) -> Result<Json<Value>, ApiError> {
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let (actor, _) = require_admin(&conn, &headers)?;
    let actor_id = req.actor_id.as_deref().unwrap_or(&actor.id);
    if (staff_id == actor.id || staff_id == actor_id) && !req.is_active {
        return Err(ApiError::bad_request(
            "Admin tidak dapat menonaktifkan akunnya sendiri.",
        ));
    }
    let changed = conn.execute(
        "UPDATE staff_profiles SET is_active = ?1 WHERE id = ?2",
        params![i64::from(req.is_active), staff_id],
    )?;
    if !req.is_active {
        conn.execute("DELETE FROM staff_sessions WHERE staff_id = ?1", params![staff_id])?;
    }
    Ok(Json(json!({ "ok": changed > 0 })))
}

pub async fn update_role(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(staff_id): Path<String>,
    Json(req): Json<UpdateRoleReq>,
) -> Result<Json<Value>, ApiError> {
    if req.role != "admin" && req.role != "operator" {
        return Err(ApiError::bad_request("Role harus admin atau operator."));
    }
    let conn = state.db.lock().map_err(|_| ApiError::internal("Lock error"))?;
    let (actor, _) = require_admin(&conn, &headers)?;
    let actor_id = req.actor_id.as_deref().unwrap_or(&actor.id);
    if (staff_id == actor.id || staff_id == actor_id) && req.role != "admin" {
        return Err(ApiError::bad_request(
            "Admin tidak dapat menurunkan role akunnya sendiri.",
        ));
    }
    let changed = conn.execute(
        "UPDATE staff_profiles SET role = ?1 WHERE id = ?2",
        params![req.role, staff_id],
    )?;
    Ok(Json(json!({ "ok": changed > 0 })))
}

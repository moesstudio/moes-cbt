use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;

#[derive(Debug)]
pub struct ApiError {
    pub status: StatusCode,
    pub message: String,
}

impl ApiError {
    pub fn bad_request(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            message: msg.into(),
        }
    }

    pub fn unauthorized(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::UNAUTHORIZED,
            message: msg.into(),
        }
    }

    pub fn forbidden(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::FORBIDDEN,
            message: msg.into(),
        }
    }

    pub fn not_found(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::NOT_FOUND,
            message: msg.into(),
        }
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            message: msg.into(),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.status, Json(json!({ "error": self.message }))).into_response()
    }
}

impl From<rusqlite::Error> for ApiError {
    fn from(err: rusqlite::Error) -> Self {
        Self::internal(format!("Database error: {err}"))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StaffProfile {
    pub id: String,
    pub username: String,
    pub email: String,
    pub full_name: String,
    pub role: String,
    pub is_active: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StaffSession {
    pub user: StaffProfile,
    pub access_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchoolSettings {
    pub id: i64,
    pub school_name: String,
    pub academic_year: String,
    pub school_tagline: String,
    pub school_logo_url: String,
    pub dinas_logo_url: String,
    pub anti_cheat_enabled: bool,
    pub require_fullscreen: bool,
    pub detect_tab_switch: bool,
    pub block_copy_paste: bool,
    pub max_violations: i64,
    pub show_score_to_student: bool,
    pub restrict_exam_browser: bool,
    pub allowed_browser_agents: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct SchoolSettingsPatch {
    pub school_name: Option<String>,
    pub academic_year: Option<String>,
    pub school_tagline: Option<String>,
    pub school_logo_url: Option<String>,
    pub dinas_logo_url: Option<String>,
    pub anti_cheat_enabled: Option<bool>,
    pub require_fullscreen: Option<bool>,
    pub detect_tab_switch: Option<bool>,
    pub block_copy_paste: Option<bool>,
    pub max_violations: Option<i64>,
    pub show_score_to_student: Option<bool>,
    pub restrict_exam_browser: Option<bool>,
    pub allowed_browser_agents: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Student {
    pub id: String,
    pub nis: String,
    pub full_name: String,
    pub class_name: String,
    pub exam_room: String,
    pub is_active: bool,
    pub active_session_token: Option<String>,
    pub last_login_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudentCard {
    pub id: String,
    pub nis: String,
    pub full_name: String,
    pub class_name: String,
    pub exam_room: String,
    pub pin: String,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudentSession {
    pub id: String,
    pub nis: String,
    pub full_name: String,
    pub class_name: String,
    pub exam_room: String,
    pub session_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Exam {
    pub id: String,
    pub created_by: Option<String>,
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
    pub created_at: String,
    pub updated_at: String,
    pub question_count: i64,
    pub default_question_weight: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Question {
    pub id: String,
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
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudentQuestion {
    pub id: String,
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
    pub weight: f64,
    pub order_index: i64,
    pub created_at: String,
}

impl From<Question> for StudentQuestion {
    fn from(q: Question) -> Self {
        Self {
            id: q.id,
            exam_id: q.exam_id,
            question_type: q.question_type,
            question_text: q.question_text,
            question_image_url: q.question_image_url,
            option_a: q.option_a,
            option_b: q.option_b,
            option_c: q.option_c,
            option_d: q.option_d,
            option_e: q.option_e,
            option_a_image_url: q.option_a_image_url,
            option_b_image_url: q.option_b_image_url,
            option_c_image_url: q.option_c_image_url,
            option_d_image_url: q.option_d_image_url,
            option_e_image_url: q.option_e_image_url,
            weight: q.weight,
            order_index: q.order_index,
            created_at: q.created_at,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AttemptStudentInfo {
    pub nis: String,
    pub full_name: String,
    pub class_name: String,
    pub exam_room: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AttemptExamInfo {
    pub title: String,
    pub subject: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExamAttempt {
    pub id: String,
    pub exam_id: String,
    pub student_id: String,
    pub status: String,
    pub answers: HashMap<String, String>,
    pub manual_scores: HashMap<String, f64>,
    pub shuffle_seed: i64,
    pub score: f64,
    pub correct_count: i64,
    pub total_questions: i64,
    pub violation_count: i64,
    pub started_at: String,
    pub submitted_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub student: Option<AttemptStudentInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exam: Option<AttemptExamInfo>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudentExamAttemptSummary {
    pub id: String,
    pub status: String,
    pub score: Option<f64>,
    pub correct_count: Option<i64>,
    pub total_questions: i64,
    pub violation_count: i64,
    pub started_at: String,
    pub submitted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudentExamListItem {
    pub id: String,
    pub title: String,
    pub subject: String,
    pub target_class: String,
    pub description: String,
    pub duration_minutes: i64,
    pub is_token_active: bool,
    pub status: String,
    pub max_violations: i64,
    pub show_result: bool,
    pub start_at: Option<String>,
    pub end_at: Option<String>,
    pub question_count: i64,
    pub attempt: Option<StudentExamAttemptSummary>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StartAttemptBrief {
    pub id: String,
    pub status: String,
    pub answers: HashMap<String, String>,
    pub violation_count: i64,
    pub shuffle_seed: i64,
    pub started_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StartExamBrief {
    pub id: String,
    pub title: String,
    pub subject: String,
    pub duration_minutes: i64,
    pub shuffle_questions: bool,
    pub shuffle_options: bool,
    pub max_violations: i64,
    pub show_result: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct StartSettingsBrief {
    pub anti_cheat_enabled: bool,
    pub require_fullscreen: bool,
    pub detect_tab_switch: bool,
    pub block_copy_paste: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct StartExamPayload {
    pub server_now: String,
    pub attempt: StartAttemptBrief,
    pub exam: StartExamBrief,
    pub settings: StartSettingsBrief,
    pub questions: Vec<StudentQuestion>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SubmitExamResult {
    pub status: String,
    pub score: Option<f64>,
    pub correct_count: Option<i64>,
    pub total_questions: i64,
    pub show_result: bool,
    pub expired_fallback: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Violation {
    pub id: String,
    pub attempt_id: String,
    pub exam_id: String,
    pub student_id: String,
    pub violation_type: String,
    pub details: String,
    pub created_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub student_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nis: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub class_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exam_title: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OverviewStats {
    pub total_students: i64,
    pub active_students: i64,
    pub locked_devices: i64,
    pub total_exams: i64,
    pub active_exams: i64,
    pub attempts_in_progress: i64,
    pub attempts_submitted: i64,
    pub attempts_disqualified: i64,
    pub avg_score: f64,
    pub total_violations: i64,
    pub recent_violations: Vec<Violation>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OptionCounts {
    #[serde(rename = "A")]
    pub a: i64,
    #[serde(rename = "B")]
    pub b: i64,
    #[serde(rename = "C")]
    pub c: i64,
    #[serde(rename = "D")]
    pub d: i64,
    #[serde(rename = "E")]
    pub e: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ItemAnalysisRow {
    pub question_id: String,
    pub order_index: i64,
    pub question_type: String,
    pub question_text: String,
    pub correct_option: String,
    pub weight: f64,
    pub total_attempts: i64,
    pub answered_count: i64,
    pub correct_count: i64,
    pub option_counts: OptionCounts,
}

#[derive(Debug, Clone, Serialize)]
pub struct ItemAnalysisResult {
    pub exam_id: String,
    pub total_attempts: i64,
    pub items: Vec<ItemAnalysisRow>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PaginatedResult<T> {
    pub data: Vec<T>,
    pub total: i64,
    pub page: i64,
    #[serde(rename = "pageSize")]
    pub page_size: i64,
}

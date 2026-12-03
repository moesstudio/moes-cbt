use crate::models::SchoolSettings;
use chrono::Utc;
use rusqlite::{params, Connection, Result};
use std::path::Path;
use uuid::Uuid;

pub fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

pub fn init_database(db_path: &Path) -> Result<Connection> {
    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;
        PRAGMA busy_timeout = 10000;

        CREATE TABLE IF NOT EXISTS school_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            school_name TEXT NOT NULL DEFAULT 'Moes CBT Sekolah',
            academic_year TEXT NOT NULL DEFAULT '2026/2027',
            school_tagline TEXT NOT NULL DEFAULT 'Ujian Berbasis Komputer (Offline LAN)',
            school_logo_url TEXT NOT NULL DEFAULT '',
            dinas_logo_url TEXT NOT NULL DEFAULT '',
            anti_cheat_enabled INTEGER NOT NULL DEFAULT 1,
            require_fullscreen INTEGER NOT NULL DEFAULT 0,
            detect_tab_switch INTEGER NOT NULL DEFAULT 1,
            block_copy_paste INTEGER NOT NULL DEFAULT 1,
            max_violations INTEGER NOT NULL DEFAULT 3,
            show_score_to_student INTEGER NOT NULL DEFAULT 1,
            restrict_exam_browser INTEGER NOT NULL DEFAULT 0,
            allowed_browser_agents TEXT NOT NULL DEFAULT 'SafeExamBrowser, SEB, ExamBrowser',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS staff_profiles (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('admin', 'operator')),
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS staff_sessions (
            token TEXT PRIMARY KEY,
            staff_id TEXT NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS students (
            id TEXT PRIMARY KEY,
            nis TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            class_name TEXT NOT NULL,
            exam_room TEXT NOT NULL DEFAULT '',
            pin_plain TEXT NOT NULL DEFAULT '123456',
            is_active INTEGER NOT NULL DEFAULT 1,
            active_session_token TEXT,
            last_login_at TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS exams (
            id TEXT PRIMARY KEY,
            created_by TEXT,
            title TEXT NOT NULL,
            subject TEXT NOT NULL,
            target_class TEXT NOT NULL DEFAULT 'Semua',
            description TEXT NOT NULL DEFAULT '',
            duration_minutes INTEGER NOT NULL DEFAULT 60,
            token TEXT NOT NULL DEFAULT '',
            is_token_active INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed')),
            shuffle_questions INTEGER NOT NULL DEFAULT 1,
            shuffle_options INTEGER NOT NULL DEFAULT 1,
            max_violations INTEGER NOT NULL DEFAULT 3,
            show_result INTEGER NOT NULL DEFAULT 1,
            start_at TEXT,
            end_at TEXT,
            default_question_weight REAL NOT NULL DEFAULT 1.0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS questions (
            id TEXT PRIMARY KEY,
            exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
            question_type TEXT NOT NULL DEFAULT 'single_choice',
            question_text TEXT NOT NULL DEFAULT '',
            question_image_url TEXT NOT NULL DEFAULT '',
            option_a TEXT NOT NULL DEFAULT '',
            option_b TEXT NOT NULL DEFAULT '',
            option_c TEXT NOT NULL DEFAULT '',
            option_d TEXT NOT NULL DEFAULT '',
            option_e TEXT NOT NULL DEFAULT '',
            option_a_image_url TEXT NOT NULL DEFAULT '',
            option_b_image_url TEXT NOT NULL DEFAULT '',
            option_c_image_url TEXT NOT NULL DEFAULT '',
            option_d_image_url TEXT NOT NULL DEFAULT '',
            option_e_image_url TEXT NOT NULL DEFAULT '',
            correct_option TEXT NOT NULL DEFAULT '',
            weight REAL NOT NULL DEFAULT 1.0,
            order_index INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS exam_attempts (
            id TEXT PRIMARY KEY,
            exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
            student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'disqualified')),
            answers_json TEXT NOT NULL DEFAULT '{}',
            manual_scores_json TEXT NOT NULL DEFAULT '{}',
            shuffle_seed INTEGER NOT NULL,
            score REAL NOT NULL DEFAULT 0,
            correct_count INTEGER NOT NULL DEFAULT 0,
            total_questions INTEGER NOT NULL DEFAULT 0,
            violation_count INTEGER NOT NULL DEFAULT 0,
            started_at TEXT NOT NULL,
            submitted_at TEXT,
            UNIQUE(exam_id, student_id)
        );

        CREATE TABLE IF NOT EXISTS violations (
            id TEXT PRIMARY KEY,
            attempt_id TEXT NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
            exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
            student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            violation_type TEXT NOT NULL,
            details TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_students_nis ON students(nis);
        CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_name);
        CREATE INDEX IF NOT EXISTS idx_questions_exam_order ON questions(exam_id, order_index);
        CREATE INDEX IF NOT EXISTS idx_attempts_exam_student ON exam_attempts(exam_id, student_id);
        CREATE INDEX IF NOT EXISTS idx_violations_created ON violations(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_violations_exam ON violations(exam_id);
        ",
    )?;

    let now = now_iso();
    conn.execute(
        "INSERT OR IGNORE INTO school_settings (
            id, school_name, academic_year, school_tagline,
            school_logo_url, dinas_logo_url,
            anti_cheat_enabled, require_fullscreen, detect_tab_switch,
            block_copy_paste, max_violations, show_score_to_student,
            restrict_exam_browser, allowed_browser_agents, updated_at
        ) VALUES (
            1, 'Moes CBT Sekolah', '2026/2027', 'Ujian Berbasis Komputer (Offline LAN)',
            '', '', 1, 0, 1, 1, 3, 1, 0, 'SafeExamBrowser, SEB, ExamBrowser', ?1
        )",
        params![now],
    )?;

    let staff_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM staff_profiles", [], |row| row.get(0))?;
    if staff_count == 0 {
        let admin_hash =
            bcrypt::hash("admin123", bcrypt::DEFAULT_COST).expect("bcrypt hash admin123");
        let proctor_hash =
            bcrypt::hash("pengawas123", bcrypt::DEFAULT_COST).expect("bcrypt hash pengawas123");

        conn.execute(
            "INSERT INTO staff_profiles (id, username, email, password_hash, full_name, role, is_active, created_at)
             VALUES (?1, 'admin', 'admin@moescbt.local', ?2, 'Administrator Utama', 'admin', 1, ?3)",
            params![Uuid::new_v4().to_string(), admin_hash, now],
        )?;
        conn.execute(
            "INSERT INTO staff_profiles (id, username, email, password_hash, full_name, role, is_active, created_at)
             VALUES (?1, 'pengawas', 'pengawas@moescbt.local', ?2, 'Operator & Pengawas', 'operator', 1, ?3)",
            params![Uuid::new_v4().to_string(), proctor_hash, now],
        )?;
    }

    Ok(conn)
}

pub fn load_school_settings(conn: &Connection) -> Result<SchoolSettings> {
    conn.query_row(
        "SELECT id, school_name, academic_year, school_tagline, school_logo_url, dinas_logo_url,
                anti_cheat_enabled, require_fullscreen, detect_tab_switch, block_copy_paste,
                max_violations, show_score_to_student, restrict_exam_browser,
                allowed_browser_agents, updated_at
         FROM school_settings WHERE id = 1",
        [],
        |r| {
            Ok(SchoolSettings {
                id: r.get(0)?,
                school_name: r.get(1)?,
                academic_year: r.get(2)?,
                school_tagline: r.get(3)?,
                school_logo_url: r.get(4)?,
                dinas_logo_url: r.get(5)?,
                anti_cheat_enabled: r.get::<_, i64>(6)? != 0,
                require_fullscreen: r.get::<_, i64>(7)? != 0,
                detect_tab_switch: r.get::<_, i64>(8)? != 0,
                block_copy_paste: r.get::<_, i64>(9)? != 0,
                max_violations: r.get(10)?,
                show_score_to_student: r.get::<_, i64>(11)? != 0,
                restrict_exam_browser: r.get::<_, i64>(12)? != 0,
                allowed_browser_agents: r.get(13)?,
                updated_at: r.get(14)?,
            })
        },
    )
}

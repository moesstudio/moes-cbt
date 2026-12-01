export type StaffRole = "admin" | "operator";

export interface StaffProfile {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role: StaffRole;
  is_active: boolean;
  created_at: string;
}

export interface StaffSession {
  user: StaffProfile;
  access_token: string;
}

export interface SchoolSettings {
  id: number;
  school_name: string;
  academic_year: string;
  school_tagline: string;
  school_logo_url: string;
  dinas_logo_url: string;
  anti_cheat_enabled: boolean;
  require_fullscreen: boolean;
  detect_tab_switch: boolean;
  block_copy_paste: boolean;
  max_violations: number;
  show_score_to_student: boolean;
  restrict_exam_browser: boolean;
  allowed_browser_agents: string;
  updated_at: string;
}

export interface Student {
  id: string;
  nis: string;
  full_name: string;
  class_name: string;
  exam_room: string;
  is_active: boolean;
  active_session_token: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface StudentCard {
  id: string;
  nis: string;
  full_name: string;
  class_name: string;
  exam_room: string;
  pin: string;
  is_active: boolean;
}

export interface StudentSession {
  id: string;
  nis: string;
  full_name: string;
  class_name: string;
  exam_room: string;
  session_token: string;
}

export type ExamStatus = "draft" | "active" | "closed";

export interface Exam {
  id: string;
  created_by: string | null;
  title: string;
  subject: string;
  target_class: string;
  description: string;
  duration_minutes: number;
  token: string;
  is_token_active: boolean;
  status: ExamStatus;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  max_violations: number;
  show_result: boolean;
  start_at: string | null;
  end_at: string | null;
  created_at: string;
  updated_at: string;
  question_count?: number;
  default_question_weight?: number;
}

export type QuestionType =
  | "single_choice"
  | "multiple_choice"
  | "short_answer"
  | "essay"
  | "essay_no_input";

export interface Question {
  id: string;
  exam_id: string;
  question_type: QuestionType;
  question_text: string;
  question_image_url: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  option_a_image_url: string;
  option_b_image_url: string;
  option_c_image_url: string;
  option_d_image_url: string;
  option_e_image_url: string;
  correct_option: string;
  weight: number;
  order_index: number;
  created_at: string;
}

export type StudentQuestion = Omit<Question, "correct_option">;

export type AttemptStatus = "in_progress" | "submitted" | "disqualified";

export interface ExamAttempt {
  id: string;
  exam_id: string;
  student_id: string;
  status: AttemptStatus;
  answers: Record<string, string>;
  manual_scores: Record<string, number>;
  shuffle_seed: number;
  score: number;
  correct_count: number;
  total_questions: number;
  violation_count: number;
  started_at: string;
  submitted_at: string | null;
  student?: {
    nis: string;
    full_name: string;
    class_name: string;
    exam_room: string;
  };
  exam?: {
    title: string;
    subject: string;
  };
}

export interface StudentExamListItem {
  id: string;
  title: string;
  subject: string;
  target_class: string;
  description: string;
  duration_minutes: number;
  is_token_active: boolean;
  status: ExamStatus;
  max_violations: number;
  show_result: boolean;
  start_at: string | null;
  end_at: string | null;
  question_count: number;
  attempt: {
    id: string;
    status: AttemptStatus;
    score: number | null;
    correct_count: number | null;
    total_questions: number;
    violation_count: number;
    started_at: string;
    submitted_at: string | null;
  } | null;
}

export interface StartExamPayload {
  server_now: string;
  attempt: {
    id: string;
    status: AttemptStatus;
    answers: Record<string, string>;
    violation_count: number;
    shuffle_seed: number;
    started_at: string;
  };
  exam: {
    id: string;
    title: string;
    subject: string;
    duration_minutes: number;
    shuffle_questions: boolean;
    shuffle_options: boolean;
    max_violations: number;
    show_result: boolean;
  };
  settings: {
    anti_cheat_enabled: boolean;
    require_fullscreen: boolean;
    detect_tab_switch: boolean;
    block_copy_paste: boolean;
  };
  questions: StudentQuestion[];
}

export interface SubmitExamResult {
  status: AttemptStatus;
  score: number | null;
  correct_count: number | null;
  total_questions: number;
  show_result: boolean;
  expired_fallback?: boolean;
}

export interface Violation {
  id: string;
  attempt_id: string;
  exam_id: string;
  student_id: string;
  violation_type: string;
  details: string;
  created_at: string;
  student_name?: string;
  nis?: string;
  class_name?: string;
  exam_title?: string;
}

export interface OverviewStats {
  total_students: number;
  active_students: number;
  locked_devices: number;
  total_exams: number;
  active_exams: number;
  attempts_in_progress: number;
  attempts_submitted: number;
  attempts_disqualified: number;
  avg_score: number;
  total_violations: number;
  recent_violations: Violation[];
}

export interface ItemAnalysisRow {
  question_id: string;
  order_index: number;
  question_type: QuestionType;
  question_text: string;
  correct_option: string;
  weight: number;
  total_attempts: number;
  answered_count: number;
  correct_count: number;
  option_counts: Record<"A" | "B" | "C" | "D" | "E", number>;
}

export interface ItemAnalysisResult {
  exam_id: string;
  total_attempts: number;
  items: ItemAnalysisRow[];
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

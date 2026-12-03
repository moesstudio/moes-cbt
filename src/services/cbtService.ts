import type {
  AttemptStatus,
  Exam,
  ExamAttempt,
  ItemAnalysisResult,
  ItemAnalysisRow,
  OverviewStats,
  PaginatedResult,
  Question,
  SchoolSettings,
  StaffProfile,
  StaffRole,
  StaffSession,
  StartExamPayload,
  Student,
  StudentCard,
  StudentExamListItem,
  StudentSession,
  SubmitExamResult,
  Violation,
} from "../types/cbt";
import type { ImportedStudentRow } from "../utils/importers";
import { blobToDataUrl } from "../utils/media";
import { createLocalServerDataService } from "./localServerDataService";
import { loadRuntimeConfig } from "./runtimeConfig";
import { createSupabaseDataService } from "./supabaseDataService";

export type StudentSortBy =
  | "class_asc"
  | "name_asc"
  | "name_desc"
  | "nis_asc"
  | "nis_desc"
  | "room_asc"
  | "newest";

export type AttemptSortBy =
  | "submitted_desc"
  | "score_desc"
  | "score_asc"
  | "violations_desc";

export interface StudentQueryParams {
  page: number;
  pageSize: number;
  search?: string;
  className?: string;
  examRoom?: string;
  sortBy?: StudentSortBy;
}

export interface AttemptQueryParams {
  page: number;
  pageSize: number;
  examId?: string;
  status?: AttemptStatus | "";
  search?: string;
  sortBy?: AttemptSortBy;
}

export interface ViolationQueryParams {
  page: number;
  pageSize: number;
  examId?: string;
  violationType?: string;
}

export interface UpsertStudentInput {
  id?: string;
  nis: string;
  full_name: string;
  class_name: string;
  exam_room: string;
  pin?: string;
  is_active: boolean;
}

export interface UpsertExamInput {
  id?: string;
  title: string;
  subject: string;
  target_class: string;
  description: string;
  duration_minutes: number;
  token: string;
  is_token_active: boolean;
  status: Exam["status"];
  shuffle_questions: boolean;
  shuffle_options: boolean;
  max_violations: number;
  show_result: boolean;
  start_at: string | null;
  end_at: string | null;
  default_question_weight?: number;
}

export interface UpsertQuestionInput {
  id?: string;
  exam_id: string;
  question_type: Question["question_type"];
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
}

export interface CbtDataService {
  readonly isDemo: boolean;
  // Public & Settings
  getSchoolSettings(): Promise<SchoolSettings>;
  updateSchoolSettings(patch: Partial<SchoolSettings>): Promise<SchoolSettings>;
  uploadMedia(blob: Blob, pathHint: string): Promise<string>;
  // Student Auth & Exam Flow
  verifyStudentLogin(nis: string, pin: string, deviceToken?: string | null): Promise<StudentSession>;
  logoutStudentSession(studentId: string, sessionToken: string): Promise<boolean>;
  getStudentExams(studentId: string, sessionToken: string): Promise<StudentExamListItem[]>;
  startOrResumeExam(
    studentId: string,
    sessionToken: string,
    examId: string,
    token?: string | null
  ): Promise<StartExamPayload>;
  saveStudentAnswer(
    attemptId: string,
    studentId: string,
    sessionToken: string,
    answers: Record<string, string>
  ): Promise<{ saved: boolean; server_now: string }>;
  submitExamAttempt(
    attemptId: string,
    studentId: string,
    sessionToken: string,
    answers?: Record<string, string> | null,
    status?: "submitted" | "disqualified"
  ): Promise<SubmitExamResult>;
  logExamViolation(
    attemptId: string,
    studentId: string,
    sessionToken: string,
    violationType: string,
    details: string,
    latestAnswers?: Record<string, string> | null
  ): Promise<{
    ignored?: boolean;
    violation_count?: number;
    max_violations?: number;
    auto_submitted?: boolean;
  }>;
  // Staff Auth & RBAC
  loginStaff(email: string, password: string): Promise<StaffSession>;
  restoreStaffSession(): Promise<StaffSession | null>;
  logoutStaff(): Promise<void>;
  changeStaffPassword(newPassword: string): Promise<void>;
  listStaffProfiles(): Promise<StaffProfile[]>;
  toggleStaffActive(staffId: string, isActive: boolean, actorId: string): Promise<boolean>;
  updateStaffRole(staffId: string, role: StaffRole, actorId: string): Promise<boolean>;
  // Admin Overview & Students
  getOverviewStats(): Promise<OverviewStats>;
  listStudents(params: StudentQueryParams): Promise<PaginatedResult<Student>>;
  listDistinctClassesAndRooms(): Promise<{ classes: string[]; rooms: string[] }>;
  upsertStudent(input: UpsertStudentInput): Promise<Student>;
  importStudents(rows: ImportedStudentRow[]): Promise<{ inserted: number; updated: number }>;
  deleteStudent(studentId: string): Promise<void>;
  assignStudentsRoom(studentIds: string[], examRoom: string): Promise<number>;
  resetDeviceLock(params: {
    studentId?: string;
    className?: string;
    examRoom?: string;
  }): Promise<number>;
  getStudentCards(params: {
    className?: string;
    examRoom?: string;
    search?: string;
  }): Promise<StudentCard[]>;
  // Exams & Questions
  listExams(): Promise<Exam[]>;
  upsertExam(input: UpsertExamInput, actorId: string): Promise<Exam>;
  duplicateExam(examId: string): Promise<Exam>;
  deleteExam(examId: string): Promise<void>;
  listQuestions(examId: string): Promise<Question[]>;
  upsertQuestion(input: UpsertQuestionInput): Promise<Question>;
  importQuestions(examId: string, items: Omit<UpsertQuestionInput, "exam_id" | "id">[]): Promise<number>;
  deleteQuestion(questionId: string): Promise<void>;
  // Scores, Grading, Analysis, Violations
  listAttempts(params: AttemptQueryParams): Promise<PaginatedResult<ExamAttempt>>;
  deleteAttempt(attemptId: string): Promise<void>;
  reopenAttempt(
    attemptId: string,
    extraMinutes?: number
  ): Promise<{ id: string; status: "in_progress"; started_at: string; extra_minutes: number }>;
  gradeEssayScores(
    attemptId: string,
    manualScores: Record<string, number>
  ): Promise<{ score: number; correct_count: number; total_questions: number }>;
  getItemAnalysis(examId: string): Promise<ItemAnalysisResult>;
  listViolations(params: ViolationQueryParams): Promise<PaginatedResult<Violation>>;
  clearViolations(): Promise<void>;
  subscribeViolations(onViolation: () => void): () => void;
}

/* ============================================================================
 * DEMO DATA SERVICE (PERSISTENT LOCALSTORAGE IMPLEMENTATION)
 * ========================================================================== */

const DEMO_DB_KEY = "moes_cbt_demo_db_v1";

interface DemoStudentRecord extends Student {
  pin: string;
}

interface DemoStaffRecord extends StaffProfile {
  password: string;
}

interface DemoDbState {
  settings: SchoolSettings;
  staff: DemoStaffRecord[];
  students: DemoStudentRecord[];
  exams: Exam[];
  questions: Question[];
  attempts: ExamAttempt[];
  violations: Violation[];
}

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createSeedDb(): DemoDbState {
  const now = new Date().toISOString();
  const exam1Id = "11111111-1111-4111-8111-111111111101";
  const exam2Id = "11111111-1111-4111-8111-111111111102";
  const exam3Id = "11111111-1111-4111-8111-111111111103";

  const staff: DemoStaffRecord[] = [
    {
      id: "aaaa1111-1111-4111-8111-111111111101",
      username: "admin",
      email: "admin@moescbt.local",
      password: "admin123",
      full_name: "Administrator Utama",
      role: "admin",
      is_active: true,
      created_at: now,
    },
    {
      id: "aaaa1111-1111-4111-8111-111111111102",
      username: "pengawas1",
      email: "pengawas@moescbt.local",
      password: "pengawas123",
      full_name: "Budi Santoso (Pengawas)",
      role: "operator",
      is_active: true,
      created_at: now,
    },
  ];

  const studentNames = [
    ["2026001", "Ahmad Fauzan", "XII IPA 1", "Ruang 01"],
    ["2026002", "Aisyah Putri Rahma", "XII IPA 1", "Ruang 01"],
    ["2026003", "Aldi Pratama", "XII IPA 1", "Ruang 01"],
    ["2026004", "Alifia Nurulita", "XII IPA 1", "Ruang 01"],
    ["2026005", "Andika Saputra", "XII IPA 2", "Ruang 01"],
    ["2026006", "Anisa Fitria", "XII IPA 2", "Ruang 01"],
    ["2026007", "Arif Hidayat", "XII IPA 2", "Ruang 02"],
    ["2026008", "Aulia Zahra", "XII IPA 2", "Ruang 02"],
    ["2026009", "Bagas Kurniawan", "XII IPS 1", "Ruang 02"],
    ["2026010", "Bunga Lestari", "XII IPS 1", "Ruang 02"],
    ["2026011", "Candra Wijaya", "XII IPS 1", "Ruang 02"],
    ["2026012", "Dewi Kartika Sari", "XII IPS 1", "Ruang 02"],
  ];

  const students: DemoStudentRecord[] = studentNames.map(([nis, name, cls, room], idx) => ({
    id: `22222222-2222-4222-8222-2222222222${String(idx + 1).padStart(2, "0")}`,
    nis,
    full_name: name,
    class_name: cls,
    exam_room: room,
    pin: "123456",
    is_active: true,
    active_session_token: idx === 2 ? "demo-locked-device-token" : null,
    last_login_at: idx < 4 ? now : null,
    created_at: now,
  }));

  const exams: Exam[] = [
    {
      id: exam1Id,
      created_by: staff[0].id,
      title: "Penilaian Akhir Semester — Matematika & Sains Terpadu",
      subject: "Matematika & IPA",
      target_class: "Semua",
      description: "Ujian komprehensif mencakup aljabar, kimia, literasi Arab/Jawa, dan soal uraian.",
      duration_minutes: 60,
      token: "MOES26",
      is_token_active: true,
      status: "active",
      shuffle_questions: true,
      shuffle_options: true,
      max_violations: 3,
      show_result: true,
      start_at: null,
      end_at: null,
      default_question_weight: 10,
      created_at: now,
      updated_at: now,
    },
    {
      id: exam2Id,
      created_by: staff[0].id,
      title: "Simulasi Literasi & Bahasa Indonesia",
      subject: "Bahasa Indonesia",
      target_class: "XII IPA 1, XII IPA 2",
      description: "Ujian latihan tanpa token untuk pengecekan perangkat siswa.",
      duration_minutes: 45,
      token: "SIMULASI",
      is_token_active: false,
      status: "active",
      shuffle_questions: false,
      shuffle_options: false,
      max_violations: 3,
      show_result: true,
      start_at: null,
      end_at: null,
      default_question_weight: 10,
      created_at: now,
      updated_at: now,
    },
    {
      id: exam3Id,
      created_by: staff[0].id,
      title: "Tryout Fisika Dasar (Draft)",
      subject: "Fisika",
      target_class: "XII IPA 1",
      description: "Persiapan ujian sekolah semester genap.",
      duration_minutes: 90,
      token: "FISIKA",
      is_token_active: true,
      status: "draft",
      shuffle_questions: true,
      shuffle_options: true,
      max_violations: 3,
      show_result: false,
      start_at: null,
      end_at: null,
      default_question_weight: 10,
      created_at: now,
      updated_at: now,
    },
  ];

  const questions: Question[] = [
    {
      id: "33333333-3333-4333-8333-333333333301",
      exam_id: exam1Id,
      question_type: "single_choice",
      question_text: "Jika diketahui fungsi $f(x) = 2x^2 - 3x + 5$, maka nilai dari $f(3)$ adalah ...",
      question_image_url: "",
      option_a: "12",
      option_b: "14",
      option_c: "16",
      option_d: "18",
      option_e: "20",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "B",
      weight: 10,
      order_index: 1,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333302",
      exam_id: exam1Id,
      question_type: "single_choice",
      question_text: "Hitunglah hasil integral tentu berikut:\n$$\\int_{0}^{2} (3x^2 + 2x)\\,dx$$",
      question_image_url: "",
      option_a: "8",
      option_b: "10",
      option_c: "12",
      option_d: "14",
      option_e: "16",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "C",
      weight: 10,
      order_index: 2,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333303",
      exam_id: exam1Id,
      question_type: "multiple_choice",
      question_text: "Pilih SEMUA pernyataan yang benar mengenai bilangan prima dan reaksi kimia $\\ce{2H2 + O2 -> 2H2O}$:",
      question_image_url: "",
      option_a: "2 adalah satu-satunya bilangan prima genap",
      option_b: "1 termasuk bilangan prima",
      option_c: "17 hanya habis dibagi 1 dan dirinya sendiri",
      option_d: "Reaksi pembentukan air menghasilkan $\\ce{H2O}$",
      option_e: "Semua bilangan ganjil adalah bilangan prima",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "A,C,D",
      weight: 15,
      order_index: 3,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333304",
      exam_id: exam1Id,
      question_type: "short_answer",
      question_text: "Protokol standar untuk transfer halaman web terenkripsi pada port 443 adalah ... (singkatan huruf kapital)",
      question_image_url: "",
      option_a: "",
      option_b: "",
      option_c: "",
      option_d: "",
      option_e: "",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "HTTPS",
      weight: 15,
      order_index: 4,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333305",
      exam_id: exam1Id,
      question_type: "single_choice",
      question_text: "Perhatikan kalimat Arab berikut:\nبِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\nLafal pertama pada kalimat tersebut adalah ...",
      question_image_url: "",
      option_a: "بِسْمِ",
      option_b: "اللَّهِ",
      option_c: "الرَّحْمَٰنِ",
      option_d: "الرَّحِيمِ",
      option_e: "الحَمْدُ",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "A",
      weight: 10,
      order_index: 5,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333306",
      exam_id: exam1Id,
      question_type: "single_choice",
      question_text: "Aksara Jawa ing ngisor iki unine yaiku:\nꦲꦤꦕꦫꦏ",
      question_image_url: "",
      option_a: "datasawala",
      option_b: "hanacaraka",
      option_c: "padhajayanya",
      option_d: "magabathanga",
      option_e: "aksara murda",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "B",
      weight: 10,
      order_index: 6,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333307",
      exam_id: exam1Id,
      question_type: "essay",
      question_text: "Jelaskan perbedaan utama antara enkripsi simetris dan asimetris dalam keamanan aplikasi web!",
      question_image_url: "",
      option_a: "",
      option_b: "",
      option_c: "",
      option_d: "",
      option_e: "",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "",
      weight: 15,
      order_index: 7,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333308",
      exam_id: exam1Id,
      question_type: "essay_no_input",
      question_text: "Gambarkan kurva parabola $y = x^2 - 4x + 3$ beserta titik potong sumbu X, sumbu Y, dan titik puncaknya pada lembar jawaban kertas!",
      question_image_url: "",
      option_a: "",
      option_b: "",
      option_c: "",
      option_d: "",
      option_e: "",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "",
      weight: 15,
      order_index: 8,
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333309",
      exam_id: exam2Id,
      question_type: "single_choice",
      question_text: "Gagasan utama dalam sebuah paragraf deduktif terletak pada ...",
      question_image_url: "",
      option_a: "Awal paragraf",
      option_b: "Tengah paragraf",
      option_c: "Akhir paragraf",
      option_d: "Awal dan akhir paragraf",
      option_e: "Seluruh kalimat penjelas",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "A",
      weight: 10,
      order_index: 1,
      created_at: now,
    },
  ];

  const attempt1Id = "44444444-4444-4444-8444-444444444401";
  const attempt2Id = "44444444-4444-4444-8444-444444444402";

  const attempts: ExamAttempt[] = [
    {
      id: attempt1Id,
      exam_id: exam1Id,
      student_id: students[1].id,
      status: "submitted",
      answers: {
        [questions[0].id]: "B",
        [questions[1].id]: "C",
        [questions[2].id]: "A,C,D",
        [questions[3].id]: "HTTPS",
        [questions[4].id]: "A",
        [questions[5].id]: "B",
        [questions[6].id]: "Enkripsi simetris memakai 1 kunci yang sama untuk enkripsi dan dekripsi, sedangkan asimetris memakai pasangan kunci publik dan privat.",
      },
      manual_scores: {
        [questions[6].id]: 14,
        [questions[7].id]: 12,
      },
      shuffle_seed: 104287,
      score: 96,
      correct_count: 6,
      total_questions: 8,
      violation_count: 1,
      started_at: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
      submitted_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    },
    {
      id: attempt2Id,
      exam_id: exam1Id,
      student_id: students[3].id,
      status: "disqualified",
      answers: {
        [questions[0].id]: "B",
        [questions[1].id]: "A",
      },
      manual_scores: {},
      shuffle_seed: 882103,
      score: 14.29,
      correct_count: 1,
      total_questions: 8,
      violation_count: 3,
      started_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      submitted_at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
  ];

  const violations: Violation[] = [
    {
      id: "55555555-5555-4555-8555-555555555501",
      attempt_id: attempt1Id,
      exam_id: exam1Id,
      student_id: students[1].id,
      violation_type: "Keluar Fullscreen",
      details: "Siswa keluar dari mode layar penuh saat mengerjakan soal.",
      created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    },
    {
      id: "55555555-5555-4555-8555-555555555502",
      attempt_id: attempt2Id,
      exam_id: exam1Id,
      student_id: students[3].id,
      violation_type: "Pindah Tab / Minimize",
      details: "Siswa meninggalkan tab halaman ujian hingga batas pelanggaran maksimal.",
      created_at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
  ];

  return {
    settings: {
      id: 1,
      school_name: "SMA Negeri 1 Nusantara",
      academic_year: "2026/2027",
      school_tagline: "Portal Ujian Berbasis Komputer Modern",
      school_logo_url: "",
      dinas_logo_url: "",
      anti_cheat_enabled: true,
      require_fullscreen: false,
      detect_tab_switch: true,
      block_copy_paste: true,
      max_violations: 3,
      show_score_to_student: true,
      restrict_exam_browser: false,
      allowed_browser_agents: "SafeExamBrowser, SEB, ExamBrowser",
      updated_at: now,
    },
    staff,
    students,
    exams,
    questions,
    attempts,
    violations,
  };
}

function loadDemoDb(): DemoDbState {
  try {
    const raw = localStorage.getItem(DEMO_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoDbState;
    }
  } catch {
    // fallback to seed
  }
  const seed = createSeedDb();
  saveDemoDb(seed);
  return seed;
}

function saveDemoDb(db: DemoDbState): void {
  try {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

export function resetDemoData(): void {
  const seed = createSeedDb();
  saveDemoDb(seed);
}

function normalizeMultiChoice(val: string): string {
  return val
    .toUpperCase()
    .replace(/\s+/g, "")
    .split(",")
    .filter(Boolean)
    .sort()
    .join(",");
}

function matchesTargetClass(targetClass: string, studentClass: string): boolean {
  if (targetClass.trim().toLowerCase() === "semua") return true;
  return targetClass
    .split(",")
    .map((c) => c.trim().toLowerCase())
    .includes(studentClass.trim().toLowerCase());
}

function assertDemoStudentSession(db: DemoDbState, studentId: string, sessionToken: string): DemoStudentRecord {
  const s = db.students.find((item) => item.id === studentId && item.is_active);
  if (!s) {
    throw new Error("SESSION_INVALID: Akun siswa tidak ditemukan atau dinonaktifkan.");
  }
  if (!sessionToken || !s.active_session_token || s.active_session_token !== sessionToken) {
    throw new Error("SESSION_INVALID: Sesi perangkat tidak valid atau telah direset oleh admin.");
  }
  return s;
}

function gradeAttempt(
  questions: Question[],
  answers: Record<string, string>,
  manualScores: Record<string, number>,
  includeManual: boolean
): { score: number; correct_count: number; total_questions: number } {
  let totalWeight = 0;
  let earnedWeight = 0;
  let correctCount = 0;

  for (const q of questions) {
    const ans = answers[q.id] ?? "";
    if (q.question_type === "essay" || q.question_type === "essay_no_input") {
      if (!includeManual) continue;
      totalWeight += q.weight;
      const val = Math.max(0, Math.min(q.weight, Number(manualScores[q.id] ?? 0) || 0));
      earnedWeight += val;
      if (val >= q.weight) correctCount += 1;
      continue;
    }

    totalWeight += q.weight;
    if (q.question_type === "multiple_choice") {
      if (normalizeMultiChoice(ans) !== "" && normalizeMultiChoice(ans) === normalizeMultiChoice(q.correct_option)) {
        correctCount += 1;
        earnedWeight += q.weight;
      }
    } else if (q.question_type === "short_answer") {
      if (ans.trim() !== "" && ans.trim().toLowerCase() === q.correct_option.trim().toLowerCase()) {
        correctCount += 1;
        earnedWeight += q.weight;
      }
    } else {
      if (ans.trim() !== "" && ans.trim().toUpperCase() === q.correct_option.trim().toUpperCase()) {
        correctCount += 1;
        earnedWeight += q.weight;
      }
    }
  }

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 10000) / 100 : 0;
  return { score, correct_count: correctCount, total_questions: questions.length };
}

export const demoDataService: CbtDataService = {
  isDemo: true,

  async getSchoolSettings() {
    return loadDemoDb().settings;
  },

  async updateSchoolSettings(patch) {
    const db = loadDemoDb();
    db.settings = {
      ...db.settings,
      ...patch,
      id: 1,
      updated_at: new Date().toISOString(),
    };
    saveDemoDb(db);
    return db.settings;
  },

  async uploadMedia(blob) {
    return blobToDataUrl(blob);
  },

  async verifyStudentLogin(nis, pin, deviceToken) {
    const db = loadDemoDb();
    const cleanNis = nis.trim().toLowerCase();
    const cleanPin = pin.trim();
    const student = db.students.find(
      (s) => s.nis.trim().toLowerCase() === cleanNis && s.pin === cleanPin && s.is_active
    );
    if (!student) {
      throw new Error("NIS atau PIN salah, atau akun dinonaktifkan.");
    }

    let sessionToken: string;
    if (student.active_session_token) {
      if (deviceToken && student.active_session_token === deviceToken) {
        sessionToken = student.active_session_token;
      } else {
        throw new Error(
          "Akun ini sedang aktif di perangkat lain. Hubungi pengawas/admin untuk reset perangkat."
        );
      }
    } else {
      sessionToken = uid("dev");
      student.active_session_token = sessionToken;
      student.last_login_at = new Date().toISOString();
      saveDemoDb(db);
    }

    return {
      id: student.id,
      nis: student.nis,
      full_name: student.full_name,
      class_name: student.class_name,
      exam_room: student.exam_room,
      session_token: sessionToken,
    };
  },

  async logoutStudentSession(studentId, sessionToken) {
    const db = loadDemoDb();
    const student = db.students.find(
      (s) => s.id === studentId && s.active_session_token === sessionToken
    );
    if (!student) return false;
    student.active_session_token = null;
    saveDemoDb(db);
    return true;
  },

  async getStudentExams(studentId, sessionToken) {
    const db = loadDemoDb();
    const student = assertDemoStudentSession(db, studentId, sessionToken);
    const nowMs = Date.now();

    return db.exams
      .filter((e) => {
        if (e.status !== "active") return false;
        if (e.start_at && nowMs < new Date(e.start_at).getTime()) return false;
        if (e.end_at && nowMs > new Date(e.end_at).getTime()) return false;
        return matchesTargetClass(e.target_class, student.class_name);
      })
      .map((e) => {
        const attempt = db.attempts.find(
          (a) => a.exam_id === e.id && a.student_id === student.id
        );
        const qCount = db.questions.filter((q) => q.exam_id === e.id).length;
        return {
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
          question_count: qCount,
          attempt: attempt
            ? {
                id: attempt.id,
                status: attempt.status,
                score: e.show_result ? attempt.score : null,
                correct_count: e.show_result ? attempt.correct_count : null,
                total_questions: attempt.total_questions,
                violation_count: attempt.violation_count,
                started_at: attempt.started_at,
                submitted_at: attempt.submitted_at,
              }
            : null,
        };
      });
  },

  async startOrResumeExam(studentId, sessionToken, examId, token) {
    const db = loadDemoDb();
    const student = assertDemoStudentSession(db, studentId, sessionToken);
    const exam = db.exams.find((e) => e.id === examId);
    if (!exam) throw new Error("Ujian tidak ditemukan.");
    if (exam.status !== "active") throw new Error("Ujian saat ini tidak aktif.");
    const nowMs = Date.now();
    if (exam.start_at && nowMs < new Date(exam.start_at).getTime()) {
      throw new Error("Ujian belum dimulai sesuai jadwal.");
    }
    if (exam.end_at && nowMs > new Date(exam.end_at).getTime()) {
      throw new Error("Waktu jadwal ujian sudah berakhir.");
    }
    if (!matchesTargetClass(exam.target_class, student.class_name)) {
      throw new Error("Ujian ini tidak ditujukan untuk kelas Anda.");
    }

    let attempt = db.attempts.find(
      (a) => a.exam_id === examId && a.student_id === student.id
    );

    if (attempt) {
      if (attempt.status !== "in_progress") {
        throw new Error("Anda sudah menyelesaikan atau terkunci pada ujian ini.");
      }
    } else {
      if (exam.is_token_active) {
        if (!token || token.trim().toUpperCase() !== exam.token.trim().toUpperCase()) {
          throw new Error("Token ujian salah! Periksa kembali token dari pengawas/admin.");
        }
      }
      attempt = {
        id: uid("att"),
        exam_id: exam.id,
        student_id: student.id,
        status: "in_progress",
        answers: {},
        manual_scores: {},
        shuffle_seed: Math.floor(Math.random() * 2147483647),
        score: 0,
        correct_count: 0,
        total_questions: 0,
        violation_count: 0,
        started_at: new Date().toISOString(),
        submitted_at: null,
      };
      db.attempts.push(attempt);
      saveDemoDb(db);
    }

    const questions = db.questions
      .filter((q) => q.exam_id === exam.id)
      .sort((a, b) => a.order_index - b.order_index)
      .map(({ correct_option: _omit, ...rest }) => rest);

    return {
      server_now: new Date().toISOString(),
      attempt: {
        id: attempt.id,
        status: attempt.status,
        answers: attempt.answers,
        violation_count: attempt.violation_count,
        shuffle_seed: attempt.shuffle_seed,
        started_at: attempt.started_at,
      },
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subject,
        duration_minutes: exam.duration_minutes,
        shuffle_questions: exam.shuffle_questions,
        shuffle_options: exam.shuffle_options,
        max_violations: exam.max_violations,
        show_result: exam.show_result,
      },
      settings: {
        anti_cheat_enabled: db.settings.anti_cheat_enabled,
        require_fullscreen: db.settings.anti_cheat_enabled && db.settings.require_fullscreen,
        detect_tab_switch: db.settings.anti_cheat_enabled && db.settings.detect_tab_switch,
        block_copy_paste: db.settings.anti_cheat_enabled && db.settings.block_copy_paste,
      },
      questions,
    };
  },

  async saveStudentAnswer(attemptId, studentId, sessionToken, answers) {
    const db = loadDemoDb();
    const student = assertDemoStudentSession(db, studentId, sessionToken);
    const attempt = db.attempts.find(
      (a) => a.id === attemptId && a.student_id === student.id
    );
    if (!attempt) throw new Error("Sesi ujian tidak ditemukan.");
    if (attempt.status !== "in_progress") {
      throw new Error("Ujian sudah dikumpulkan atau dikunci.");
    }
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    if (exam && exam.duration_minutes > 0) {
      const deadline =
        new Date(attempt.started_at).getTime() + (exam.duration_minutes + 1) * 60 * 1000;
      if (Date.now() > deadline) {
        throw new Error("TIME_EXPIRED: Batas waktu pengerjaan ujian telah berakhir.");
      }
    }

    attempt.answers = { ...answers };
    saveDemoDb(db);
    return { saved: true, server_now: new Date().toISOString() };
  },

  async submitExamAttempt(attemptId, studentId, sessionToken, answers, status = "submitted") {
    const db = loadDemoDb();
    const student = assertDemoStudentSession(db, studentId, sessionToken);
    const attempt = db.attempts.find(
      (a) => a.id === attemptId && a.student_id === student.id
    );
    if (!attempt) throw new Error("Sesi ujian tidak ditemukan.");
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    if (!exam) throw new Error("Ujian tidak ditemukan.");

    if (attempt.status !== "in_progress") {
      return {
        status: attempt.status,
        score: exam.show_result ? attempt.score : null,
        correct_count: exam.show_result ? attempt.correct_count : null,
        total_questions: attempt.total_questions,
        show_result: exam.show_result,
      };
    }

    const deadlineMs =
      exam.duration_minutes > 0
        ? new Date(attempt.started_at).getTime() + (exam.duration_minutes + 2) * 60 * 1000
        : Infinity;
    const isExpired = Date.now() > deadlineMs;
    const finalAnswers = isExpired ? attempt.answers : answers ?? attempt.answers;

    const examQuestions = db.questions.filter((q) => q.exam_id === exam.id);
    const graded = gradeAttempt(examQuestions, finalAnswers, {}, false);

    attempt.answers = { ...finalAnswers };
    attempt.status = status === "disqualified" ? "disqualified" : "submitted";
    attempt.score = graded.score;
    attempt.correct_count = graded.correct_count;
    attempt.total_questions = graded.total_questions;
    attempt.submitted_at = new Date().toISOString();
    saveDemoDb(db);

    return {
      status: attempt.status,
      score: exam.show_result ? attempt.score : null,
      correct_count: exam.show_result ? attempt.correct_count : null,
      total_questions: attempt.total_questions,
      show_result: exam.show_result,
      expired_fallback: isExpired,
    };
  },

  async logExamViolation(attemptId, studentId, sessionToken, violationType, details, latestAnswers) {
    const db = loadDemoDb();
    const student = assertDemoStudentSession(db, studentId, sessionToken);
    const attempt = db.attempts.find(
      (a) => a.id === attemptId && a.student_id === student.id
    );
    if (!attempt || attempt.status !== "in_progress") {
      return { ignored: true };
    }
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    if (!exam) return { ignored: true };

    db.violations.unshift({
      id: uid("vio"),
      attempt_id: attempt.id,
      exam_id: exam.id,
      student_id: student.id,
      violation_type: violationType,
      details,
      created_at: new Date().toISOString(),
    });
    attempt.violation_count += 1;

    let autoSubmitted = false;
    if (attempt.violation_count >= exam.max_violations) {
      const answersToLock = latestAnswers ?? attempt.answers;
      const examQuestions = db.questions.filter((q) => q.exam_id === exam.id);
      const graded = gradeAttempt(examQuestions, answersToLock, {}, false);
      attempt.answers = { ...answersToLock };
      attempt.status = "disqualified";
      attempt.score = graded.score;
      attempt.correct_count = graded.correct_count;
      attempt.total_questions = graded.total_questions;
      attempt.submitted_at = new Date().toISOString();
      autoSubmitted = true;
    }

    saveDemoDb(db);
    return {
      violation_count: attempt.violation_count,
      max_violations: exam.max_violations,
      auto_submitted: autoSubmitted,
    };
  },

  async loginStaff(email, password) {
    const db = loadDemoDb();
    const cleanEmail = email.trim().toLowerCase();
    const user = db.staff.find(
      (u) =>
        (u.email.toLowerCase() === cleanEmail || u.username.toLowerCase() === cleanEmail) &&
        u.password === password
    );
    if (!user) throw new Error("Email/username atau kata sandi salah.");
    if (!user.is_active) throw new Error("Akun staf ini sedang dinonaktifkan.");
    const { password: _omit, ...profile } = user;
    return { user: profile, access_token: uid("staff-jwt") };
  },

  async restoreStaffSession() {
    return null;
  },

  async logoutStaff() {
    // no-op for demo
  },

  async changeStaffPassword(newPassword) {
    if (newPassword.length < 6) {
      throw new Error("Kata sandi minimal 6 karakter.");
    }
    const db = loadDemoDb();
    if (db.staff[0]) {
      db.staff[0].password = newPassword;
      saveDemoDb(db);
    }
  },

  async listStaffProfiles() {
    return loadDemoDb().staff.map(({ password: _omit, ...profile }) => profile);
  },

  async toggleStaffActive(staffId, isActive, actorId) {
    if (staffId === actorId && !isActive) {
      throw new Error("Admin tidak dapat menonaktifkan akunnya sendiri.");
    }
    const db = loadDemoDb();
    const target = db.staff.find((s) => s.id === staffId);
    if (!target) return false;
    target.is_active = isActive;
    saveDemoDb(db);
    return true;
  },

  async updateStaffRole(staffId, role, actorId) {
    if (staffId === actorId && role !== "admin") {
      throw new Error("Admin tidak dapat menurunkan role akunnya sendiri.");
    }
    const db = loadDemoDb();
    const target = db.staff.find((s) => s.id === staffId);
    if (!target) return false;
    target.role = role;
    saveDemoDb(db);
    return true;
  },

  async getOverviewStats() {
    const db = loadDemoDb();
    const finishedAttempts = db.attempts.filter((a) => a.status !== "in_progress");
    const avgScore =
      finishedAttempts.length > 0
        ? Math.round(
            (finishedAttempts.reduce((acc, a) => acc + a.score, 0) / finishedAttempts.length) *
              100
          ) / 100
        : 0;

    const recentViolations = db.violations.slice(0, 20).map((v) => {
      const stu = db.students.find((s) => s.id === v.student_id);
      const ex = db.exams.find((e) => e.id === v.exam_id);
      return {
        ...v,
        student_name: stu?.full_name ?? "Siswa",
        nis: stu?.nis ?? "-",
        class_name: stu?.class_name ?? "-",
        exam_title: ex?.title ?? "-",
      };
    });

    return {
      total_students: db.students.length,
      active_students: db.students.filter((s) => s.is_active).length,
      locked_devices: db.students.filter((s) => Boolean(s.active_session_token)).length,
      total_exams: db.exams.length,
      active_exams: db.exams.filter((e) => e.status === "active").length,
      attempts_in_progress: db.attempts.filter((a) => a.status === "in_progress").length,
      attempts_submitted: db.attempts.filter((a) => a.status === "submitted").length,
      attempts_disqualified: db.attempts.filter((a) => a.status === "disqualified").length,
      avg_score: avgScore,
      total_violations: db.violations.length,
      recent_violations: recentViolations,
    };
  },

  async listStudents({ page, pageSize, search, className, examRoom, sortBy = "class_asc" }) {
    const db = loadDemoDb();
    const q = (search ?? "").trim().toLowerCase();
    const filtered = db.students
      .filter((s) => {
        if (className && s.class_name !== className) return false;
        if (examRoom && s.exam_room !== examRoom) return false;
        if (
          q &&
          !s.nis.toLowerCase().includes(q) &&
          !s.full_name.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "name_asc":
            return a.full_name.localeCompare(b.full_name) || a.nis.localeCompare(b.nis);
          case "name_desc":
            return b.full_name.localeCompare(a.full_name) || a.nis.localeCompare(b.nis);
          case "nis_asc":
            return a.nis.localeCompare(b.nis, undefined, { numeric: true });
          case "nis_desc":
            return b.nis.localeCompare(a.nis, undefined, { numeric: true });
          case "room_asc":
            return (
              (a.exam_room || "zzz").localeCompare(b.exam_room || "zzz") ||
              a.full_name.localeCompare(b.full_name)
            );
          case "newest":
            return b.created_at.localeCompare(a.created_at);
          case "class_asc":
          default:
            return (
              a.class_name.localeCompare(b.class_name) ||
              a.full_name.localeCompare(b.full_name)
            );
        }
      })
      .map(({ pin: _omit, ...rest }) => rest);

    const start = (page - 1) * pageSize;
    return {
      data: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  },

  async listDistinctClassesAndRooms() {
    const db = loadDemoDb();
    const classes = Array.from(new Set(db.students.map((s) => s.class_name).filter(Boolean))).sort();
    const rooms = Array.from(new Set(db.students.map((s) => s.exam_room).filter(Boolean))).sort();
    return { classes, rooms };
  },

  async upsertStudent(input) {
    const db = loadDemoDb();
    const cleanNis = input.nis.trim();
    if (input.id) {
      const target = db.students.find((s) => s.id === input.id);
      if (!target) throw new Error("Siswa tidak ditemukan.");
      target.nis = cleanNis;
      target.full_name = input.full_name.trim();
      target.class_name = input.class_name.trim();
      target.exam_room = input.exam_room.trim();
      target.is_active = input.is_active;
      if (input.pin?.trim()) target.pin = input.pin.trim();
      saveDemoDb(db);
      const { pin: _omit, ...rest } = target;
      return rest;
    }

    if (db.students.some((s) => s.nis.toLowerCase() === cleanNis.toLowerCase())) {
      throw new Error(`NIS ${cleanNis} sudah terdaftar.`);
    }
    const created: DemoStudentRecord = {
      id: uid("stu"),
      nis: cleanNis,
      full_name: input.full_name.trim(),
      class_name: input.class_name.trim(),
      exam_room: input.exam_room.trim(),
      pin: input.pin?.trim() || "123456",
      is_active: input.is_active,
      active_session_token: null,
      last_login_at: null,
      created_at: new Date().toISOString(),
    };
    db.students.push(created);
    saveDemoDb(db);
    const { pin: _omit, ...rest } = created;
    return rest;
  },

  async importStudents(rows) {
    const db = loadDemoDb();
    let inserted = 0;
    let updated = 0;
    for (const r of rows) {
      const existing = db.students.find((s) => s.nis.toLowerCase() === r.nis.toLowerCase());
      if (existing) {
        existing.full_name = r.full_name;
        existing.class_name = r.class_name;
        existing.exam_room = r.exam_room;
        existing.pin = r.pin || existing.pin;
        existing.is_active = r.is_active;
        updated += 1;
      } else {
        db.students.push({
          id: uid("stu"),
          nis: r.nis,
          full_name: r.full_name,
          class_name: r.class_name,
          exam_room: r.exam_room,
          pin: r.pin || "123456",
          is_active: r.is_active,
          active_session_token: null,
          last_login_at: null,
          created_at: new Date().toISOString(),
        });
        inserted += 1;
      }
    }
    saveDemoDb(db);
    return { inserted, updated };
  },

  async deleteStudent(studentId) {
    const db = loadDemoDb();
    db.students = db.students.filter((s) => s.id !== studentId);
    db.attempts = db.attempts.filter((a) => a.student_id !== studentId);
    db.violations = db.violations.filter((v) => v.student_id !== studentId);
    saveDemoDb(db);
  },

  async assignStudentsRoom(studentIds, examRoom) {
    const db = loadDemoDb();
    const idSet = new Set(studentIds);
    let count = 0;
    for (const s of db.students) {
      if (idSet.has(s.id)) {
        s.exam_room = examRoom.trim();
        count += 1;
      }
    }
    saveDemoDb(db);
    return count;
  },

  async resetDeviceLock({ studentId, className, examRoom }) {
    const db = loadDemoDb();
    let count = 0;
    for (const s of db.students) {
      if (!s.active_session_token) continue;
      if (studentId && s.id !== studentId) continue;
      if (className && s.class_name !== className) continue;
      if (examRoom && s.exam_room !== examRoom) continue;
      s.active_session_token = null;
      count += 1;
    }
    saveDemoDb(db);
    return count;
  },

  async getStudentCards({ className, examRoom, search }) {
    const db = loadDemoDb();
    const q = (search ?? "").trim().toLowerCase();
    return db.students
      .filter((s) => {
        if (className && s.class_name !== className) return false;
        if (examRoom && s.exam_room !== examRoom) return false;
        if (q && !s.nis.toLowerCase().includes(q) && !s.full_name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.class_name.localeCompare(b.class_name) || a.full_name.localeCompare(b.full_name))
      .map((s) => ({
        id: s.id,
        nis: s.nis,
        full_name: s.full_name,
        class_name: s.class_name,
        exam_room: s.exam_room,
        pin: s.pin,
        is_active: s.is_active,
      }));
  },

  async listExams() {
    const db = loadDemoDb();
    return db.exams
      .map((e) => ({
        ...e,
        question_count: db.questions.filter((q) => q.exam_id === e.id).length,
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async upsertExam(input, actorId) {
    const db = loadDemoDb();
    const now = new Date().toISOString();
    const questionWeight = Math.max(0.1, Number(input.default_question_weight) || 1);
    if (input.id) {
      const target = db.exams.find((e) => e.id === input.id);
      if (!target) throw new Error("Ujian tidak ditemukan.");
      Object.assign(target, {
        ...input,
        default_question_weight: questionWeight,
        updated_at: now,
      });
      for (const q of db.questions) {
        if (q.exam_id === input.id) {
          q.weight = questionWeight;
        }
      }
      saveDemoDb(db);
      return target;
    }
    const created: Exam = {
      ...input,
      default_question_weight: questionWeight,
      id: uid("exam"),
      created_by: actorId,
      created_at: now,
      updated_at: now,
    };
    db.exams.unshift(created);
    saveDemoDb(db);
    return created;
  },

  async duplicateExam(examId) {
    const db = loadDemoDb();
    const src = db.exams.find((e) => e.id === examId);
    if (!src) throw new Error("Paket ujian sumber tidak ditemukan.");

    const now = new Date().toISOString();
    const token = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const questionWeight = src.default_question_weight ?? 1;
    const clonedExam: Exam = {
      ...src,
      id: uid("exam"),
      title: `${src.title} (Salinan)`,
      token,
      status: "draft",
      start_at: null,
      end_at: null,
      default_question_weight: questionWeight,
      created_at: now,
    };
    db.exams.push(clonedExam);

    const srcQuestions = db.questions
      .filter((q) => q.exam_id === examId)
      .sort((a, b) => a.order_index - b.order_index || a.created_at.localeCompare(b.created_at));

    for (const q of srcQuestions) {
      db.questions.push({
        ...q,
        id: uid("q"),
        exam_id: clonedExam.id,
        weight: questionWeight,
        created_at: now,
      });
    }

    saveDemoDb(db);
    return { ...clonedExam, question_count: srcQuestions.length };
  },

  async deleteExam(examId) {
    const db = loadDemoDb();
    db.exams = db.exams.filter((e) => e.id !== examId);
    db.questions = db.questions.filter((q) => q.exam_id !== examId);
    db.attempts = db.attempts.filter((a) => a.exam_id !== examId);
    db.violations = db.violations.filter((v) => v.exam_id !== examId);
    saveDemoDb(db);
  },

  async listQuestions(examId) {
    return loadDemoDb()
      .questions.filter((q) => q.exam_id === examId)
      .sort((a, b) => a.order_index - b.order_index || a.created_at.localeCompare(b.created_at));
  },

  async upsertQuestion(input) {
    const db = loadDemoDb();
    if (input.id) {
      const target = db.questions.find((q) => q.id === input.id);
      if (!target) throw new Error("Soal tidak ditemukan.");
      Object.assign(target, input);
      saveDemoDb(db);
      return target;
    }
    const created: Question = {
      ...input,
      id: uid("q"),
      created_at: new Date().toISOString(),
    };
    db.questions.push(created);
    saveDemoDb(db);
    return created;
  },

  async importQuestions(examId, items) {
    const db = loadDemoDb();
    const existingCount = db.questions.filter((q) => q.exam_id === examId).length;
    items.forEach((item, idx) => {
      db.questions.push({
        ...item,
        id: uid("q"),
        exam_id: examId,
        order_index: existingCount + idx + 1,
        created_at: new Date().toISOString(),
      });
    });
    saveDemoDb(db);
    return items.length;
  },

  async deleteQuestion(questionId) {
    const db = loadDemoDb();
    db.questions = db.questions.filter((q) => q.id !== questionId);
    saveDemoDb(db);
  },

  async listAttempts({ page, pageSize, examId, status, search, sortBy = "submitted_desc" }) {
    const db = loadDemoDb();
    const q = (search ?? "").trim().toLowerCase();

    const enriched = db.attempts
      .map((a) => {
        const stu = db.students.find((s) => s.id === a.student_id);
        const ex = db.exams.find((e) => e.id === a.exam_id);
        return {
          ...a,
          student: stu
            ? {
                nis: stu.nis,
                full_name: stu.full_name,
                class_name: stu.class_name,
                exam_room: stu.exam_room,
              }
            : undefined,
          exam: ex ? { title: ex.title, subject: ex.subject } : undefined,
        };
      })
      .filter((a) => {
        if (examId && a.exam_id !== examId) return false;
        if (status && a.status !== status) return false;
        if (
          q &&
          !(a.student?.nis.toLowerCase().includes(q) || a.student?.full_name.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeCmp = (b.submitted_at ?? b.started_at).localeCompare(
          a.submitted_at ?? a.started_at
        );
        switch (sortBy) {
          case "score_desc":
            return b.score - a.score || timeCmp;
          case "score_asc":
            return a.score - b.score || timeCmp;
          case "violations_desc":
            return b.violation_count - a.violation_count || timeCmp;
          case "submitted_desc":
          default:
            return timeCmp;
        }
      });

    const start = (page - 1) * pageSize;
    return {
      data: enriched.slice(start, start + pageSize),
      total: enriched.length,
      page,
      pageSize,
    };
  },

  async deleteAttempt(attemptId) {
    const db = loadDemoDb();
    db.attempts = db.attempts.filter((a) => a.id !== attemptId);
    db.violations = db.violations.filter((v) => v.attempt_id !== attemptId);
    saveDemoDb(db);
  },

  async reopenAttempt(attemptId, extraMinutes = 0) {
    const db = loadDemoDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt) throw new Error("Data pengerjaan ujian tidak ditemukan.");
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    if (!exam) throw new Error("Paket ujian tidak ditemukan.");

    const extra = Math.max(0, Math.min(180, Math.round(extraMinutes || 0)));
    const nowMs = Date.now();
    let newStartedAt = attempt.started_at;
    if (extra > 0 && exam.duration_minutes > 0) {
      const shiftedStart = new Date(attempt.started_at).getTime() + extra * 60_000;
      const minStartForRemaining = nowMs - Math.max(0, exam.duration_minutes - extra) * 60_000;
      newStartedAt = new Date(Math.min(nowMs, Math.max(shiftedStart, minStartForRemaining))).toISOString();
    }

    attempt.status = "in_progress";
    attempt.submitted_at = null;
    attempt.violation_count = 0;
    attempt.started_at = newStartedAt;

    db.violations.unshift({
      id: uid("vio"),
      attempt_id: attempt.id,
      exam_id: attempt.exam_id,
      student_id: attempt.student_id,
      violation_type: "PROCTOR_REOPEN",
      details:
        extra > 0
          ? `Sesi dibuka kembali oleh Staf (+${extra} menit)`
          : "Sesi dibuka kembali oleh Staf",
      created_at: new Date().toISOString(),
    });

    saveDemoDb(db);
    return {
      id: attempt.id,
      status: "in_progress",
      started_at: newStartedAt,
      extra_minutes: extra,
    };
  },

  async gradeEssayScores(attemptId, manualScores) {
    const db = loadDemoDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt) throw new Error("Data pengerjaan tidak ditemukan.");
    const examQuestions = db.questions.filter((q) => q.exam_id === attempt.exam_id);
    const graded = gradeAttempt(examQuestions, attempt.answers, manualScores, true);

    attempt.manual_scores = { ...manualScores };
    attempt.score = graded.score;
    attempt.correct_count = graded.correct_count;
    attempt.total_questions = graded.total_questions;
    saveDemoDb(db);
    return graded;
  },

  async getItemAnalysis(examId) {
    const db = loadDemoDb();
    const finished = db.attempts.filter(
      (a) => a.exam_id === examId && a.status !== "in_progress"
    );
    const qs = db.questions
      .filter((q) => q.exam_id === examId)
      .sort((a, b) => a.order_index - b.order_index);

    const items: ItemAnalysisRow[] = qs.map((q) => {
      let answeredCount = 0;
      let correctCount = 0;
      const optionCounts: Record<"A" | "B" | "C" | "D" | "E", number> = {
        A: 0,
        B: 0,
        C: 0,
        D: 0,
        E: 0,
      };

      for (const a of finished) {
        const rawAns = (a.answers[q.id] ?? "").trim();
        if (rawAns) answeredCount += 1;

        for (const opt of ["A", "B", "C", "D", "E"] as const) {
          const parts = rawAns.toUpperCase().split(",").map((x) => x.trim());
          if (parts.includes(opt)) optionCounts[opt] += 1;
        }

        if (q.question_type === "single_choice") {
          if (rawAns.toUpperCase() === q.correct_option.trim().toUpperCase() && rawAns !== "") {
            correctCount += 1;
          }
        } else if (q.question_type === "short_answer") {
          if (rawAns.toLowerCase() === q.correct_option.trim().toLowerCase() && rawAns !== "") {
            correctCount += 1;
          }
        } else if (q.question_type === "multiple_choice") {
          if (
            normalizeMultiChoice(rawAns) !== "" &&
            normalizeMultiChoice(rawAns) === normalizeMultiChoice(q.correct_option)
          ) {
            correctCount += 1;
          }
        } else {
          const manual = Number(a.manual_scores[q.id] ?? 0);
          if (manual >= q.weight) correctCount += 1;
        }
      }

      return {
        question_id: q.id,
        order_index: q.order_index,
        question_type: q.question_type,
        question_text: q.question_text,
        correct_option: q.correct_option,
        weight: q.weight,
        total_attempts: finished.length,
        answered_count: answeredCount,
        correct_count: correctCount,
        option_counts: optionCounts,
      };
    });

    return {
      exam_id: examId,
      total_attempts: finished.length,
      items,
    };
  },

  async listViolations({ page, pageSize, examId, violationType }) {
    const db = loadDemoDb();
    const enriched = db.violations
      .map((v) => {
        const stu = db.students.find((s) => s.id === v.student_id);
        const ex = db.exams.find((e) => e.id === v.exam_id);
        return {
          ...v,
          student_name: stu?.full_name ?? "Siswa",
          nis: stu?.nis ?? "-",
          class_name: stu?.class_name ?? "-",
          exam_title: ex?.title ?? "-",
        };
      })
      .filter((v) => {
        if (examId && v.exam_id !== examId) return false;
        if (violationType && v.violation_type !== violationType) return false;
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const start = (page - 1) * pageSize;
    return {
      data: enriched.slice(start, start + pageSize),
      total: enriched.length,
      page,
      pageSize,
    };
  },

  async clearViolations() {
    const db = loadDemoDb();
    db.violations = [];
    saveDemoDb(db);
  },

  subscribeViolations() {
    return () => {};
  },
};

let activeService: CbtDataService = demoDataService;

export async function initCbtService(): Promise<{ isDemo: boolean; source: string }> {
  const cfg = await loadRuntimeConfig();
  if (cfg.source === "local-server") {
    activeService = createLocalServerDataService(cfg.apiBaseUrl);
    return { isDemo: false, source: cfg.source };
  }
  if (cfg.source !== "demo" && cfg.supabaseUrl && cfg.supabaseAnonKey) {
    activeService = createSupabaseDataService(cfg.supabaseUrl, cfg.supabaseAnonKey);
    return { isDemo: false, source: cfg.source };
  }
  activeService = demoDataService;
  return { isDemo: true, source: "demo" };
}

export const cbtService: CbtDataService = new Proxy({} as CbtDataService, {
  get(_target, prop) {
    const value = Reflect.get(activeService, prop, activeService);
    return typeof value === "function" ? value.bind(activeService) : value;
  },
});

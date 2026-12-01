import { createClient } from "@supabase/supabase-js";
import type { CbtDataService } from "./cbtService";
import type {
  Exam,
  ExamAttempt,
  ItemAnalysisResult,
  OverviewStats,
  Question,
  SchoolSettings,
  StaffProfile,
  StaffSession,
  StartExamPayload,
  Student,
  StudentCard,
  StudentExamListItem,
  StudentSession,
  SubmitExamResult,
  Violation,
} from "../types/cbt";

const EXAM_WEIGHT_STORAGE_KEY = "moes_cbt_exam_weights";

function readSavedExamWeight(examId: string): number | null {
  try {
    const raw = localStorage.getItem(EXAM_WEIGHT_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, number>;
    const val = Number(map[examId]);
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

function saveExamWeight(examId: string, weight: number): void {
  try {
    const raw = localStorage.getItem(EXAM_WEIGHT_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[examId] = weight;
    localStorage.setItem(EXAM_WEIGHT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function unwrap<T>(data: T | null, error: { message: string } | null, fallbackMsg: string): T {
  if (error) {
    throw new Error(error.message || fallbackMsg);
  }
  if (data === null) {
    throw new Error(fallbackMsg);
  }
  return data;
}

export function createSupabaseDataService(
  supabaseUrl: string,
  supabaseAnonKey: string
): CbtDataService {
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });

  return {
    isDemo: false,

    async getSchoolSettings() {
      const { data, error } = await supabase
        .from("school_settings")
        .select("*")
        .eq("id", 1)
        .single();
      return unwrap(data as SchoolSettings | null, error, "Gagal memuat pengaturan sekolah.");
    },

    async updateSchoolSettings(patch) {
      const { data, error } = await supabase
        .from("school_settings")
        .update(patch)
        .eq("id", 1)
        .select("*")
        .single();
      return unwrap(data as SchoolSettings | null, error, "Gagal menyimpan pengaturan sekolah.");
    },

    async uploadMedia(blob, pathHint) {
      const safeName = pathHint.replace(/[^a-zA-Z0-9._-]/g, "-");
      const objectPath = `${new Date().toISOString().slice(0, 10)}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}-${safeName}`;

      const { error } = await supabase.storage
        .from("cbt-media")
        .upload(objectPath, blob, {
          contentType: blob.type || "image/webp",
          cacheControl: "31536000",
          upsert: false,
        });
      if (error) {
        throw new Error(error.message || "Gagal mengunggah media ke penyimpanan.");
      }
      const { data } = supabase.storage.from("cbt-media").getPublicUrl(objectPath);
      return data.publicUrl;
    },

    async verifyStudentLogin(nis, pin, deviceToken) {
      const { data, error } = await supabase.rpc("verify_student_login", {
        p_nis: nis,
        p_pin: pin,
        p_device_token: deviceToken ?? null,
      });
      return unwrap(data as StudentSession | null, error, "Login siswa gagal.");
    },

    async logoutStudentSession(studentId, sessionToken) {
      const { data, error } = await supabase.rpc("logout_student_session", {
        p_student_id: studentId,
        p_session_token: sessionToken,
      });
      if (error) return false;
      return Boolean(data);
    },

    async getStudentExams(studentId, sessionToken) {
      const { data, error } = await supabase.rpc("get_student_exams", {
        p_student_id: studentId,
        p_session_token: sessionToken,
      });
      return unwrap(data as StudentExamListItem[] | null, error, "Gagal memuat daftar ujian.");
    },

    async startOrResumeExam(studentId, sessionToken, examId, token) {
      const { data, error } = await supabase.rpc("start_or_resume_exam", {
        p_student_id: studentId,
        p_session_token: sessionToken,
        p_exam_id: examId,
        p_token: token ?? null,
      });
      return unwrap(data as StartExamPayload | null, error, "Gagal memulai ujian.");
    },

    async saveStudentAnswer(attemptId, studentId, sessionToken, answers) {
      const { data, error } = await supabase.rpc("save_student_answer", {
        p_attempt_id: attemptId,
        p_student_id: studentId,
        p_session_token: sessionToken,
        p_answers: answers,
      });
      return unwrap(
        data as { saved: boolean; server_now: string } | null,
        error,
        "Gagal menyimpan jawaban."
      );
    },

    async submitExamAttempt(attemptId, studentId, sessionToken, answers, status = "submitted") {
      const { data, error } = await supabase.rpc("submit_exam_attempt", {
        p_attempt_id: attemptId,
        p_student_id: studentId,
        p_session_token: sessionToken,
        p_answers: answers ?? null,
        p_status: status,
      });
      return unwrap(data as SubmitExamResult | null, error, "Gagal mengumpulkan ujian.");
    },

    async logExamViolation(attemptId, studentId, sessionToken, violationType, details, latestAnswers) {
      const { data, error } = await supabase.rpc("log_exam_violation", {
        p_attempt_id: attemptId,
        p_student_id: studentId,
        p_session_token: sessionToken,
        p_violation_type: violationType,
        p_details: details,
        p_latest_answers: latestAnswers ?? null,
      });
      return unwrap(
        data as {
          ignored?: boolean;
          violation_count?: number;
          max_violations?: number;
          auto_submitted?: boolean;
        } | null,
        error,
        "Gagal mencatat pelanggaran."
      );
    },

    async loginStaff(email, password) {
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr || !authData.user || !authData.session) {
        throw new Error(authErr?.message || "Email atau kata sandi salah.");
      }

      const { data: profile, error: profErr } = await supabase
        .from("staff_profiles")
        .select("id, username, full_name, role, is_active, created_at")
        .eq("id", authData.user.id)
        .single();

      if (profErr || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        throw new Error("Akun ini belum terdaftar sebagai staf aktif.");
      }

      return {
        user: {
          ...(profile as Omit<StaffProfile, "email">),
          email: authData.user.email ?? profile.username,
        },
        access_token: authData.session.access_token,
      };
    },

    async restoreStaffSession(): Promise<StaffSession | null> {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session?.user) return null;

      const { data: profile, error } = await supabase
        .from("staff_profiles")
        .select("id, username, full_name, role, is_active, created_at")
        .eq("id", session.user.id)
        .single();

      if (error || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        return null;
      }

      return {
        user: {
          ...(profile as Omit<StaffProfile, "email">),
          email: session.user.email ?? profile.username,
        },
        access_token: session.access_token,
      };
    },

    async logoutStaff() {
      await supabase.auth.signOut();
    },

    async changeStaffPassword(newPassword) {
      if (newPassword.length < 6) {
        throw new Error("Kata sandi minimal 6 karakter.");
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
    },

    async listStaffProfiles() {
      const { data, error } = await supabase
        .from("staff_profiles")
        .select("id, username, full_name, role, is_active, created_at")
        .order("created_at", { ascending: true });
      const rows = unwrap(
        data as Omit<StaffProfile, "email">[] | null,
        error,
        "Gagal memuat daftar staf."
      );
      return rows.map((r) => ({ ...r, email: r.username }));
    },

    async toggleStaffActive(staffId, isActive) {
      const { data, error } = await supabase.rpc("admin_toggle_staff", {
        p_staff_id: staffId,
        p_is_active: isActive,
      });
      return Boolean(unwrap(data as boolean | null, error, "Gagal mengubah status staf."));
    },

    async updateStaffRole(staffId, role) {
      const { data, error } = await supabase.rpc("admin_update_staff_role", {
        p_staff_id: staffId,
        p_role: role,
      });
      return Boolean(unwrap(data as boolean | null, error, "Gagal mengubah role staf."));
    },

    async getOverviewStats() {
      const { data, error } = await supabase.rpc("admin_get_overview_stats");
      return unwrap(data as OverviewStats | null, error, "Gagal memuat ringkasan statistik.");
    },

    async listStudents({ page, pageSize, search, className, examRoom, sortBy = "class_asc" }) {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      let query = supabase
        .from("students")
        .select(
          "id, nis, full_name, class_name, exam_room, is_active, active_session_token, last_login_at, created_at",
          { count: "exact" }
        );

      switch (sortBy) {
        case "name_asc":
          query = query.order("full_name", { ascending: true }).order("nis", { ascending: true });
          break;
        case "name_desc":
          query = query.order("full_name", { ascending: false }).order("nis", { ascending: true });
          break;
        case "nis_asc":
          query = query.order("nis", { ascending: true });
          break;
        case "nis_desc":
          query = query.order("nis", { ascending: false });
          break;
        case "room_asc":
          query = query.order("exam_room", { ascending: true }).order("full_name", { ascending: true });
          break;
        case "newest":
          query = query.order("created_at", { ascending: false });
          break;
        case "class_asc":
        default:
          query = query.order("class_name", { ascending: true }).order("full_name", { ascending: true });
          break;
      }

      query = query.range(from, to);

      if (className) query = query.eq("class_name", className);
      if (examRoom) query = query.eq("exam_room", examRoom);
      if (search?.trim()) {
        const term = search.trim();
        query = query.or(`nis.ilike.%${term}%,full_name.ilike.%${term}%`);
      }

      const { data, count, error } = await query;
      if (error) throw new Error(error.message);
      return {
        data: (data as Student[]) ?? [],
        total: count ?? 0,
        page,
        pageSize,
      };
    },

    async listDistinctClassesAndRooms() {
      const { data, error } = await supabase
        .from("students")
        .select("class_name, exam_room");
      if (error) throw new Error(error.message);
      const rows = (data as { class_name: string; exam_room: string }[]) ?? [];
      return {
        classes: Array.from(new Set(rows.map((r) => r.class_name).filter(Boolean))).sort(),
        rooms: Array.from(new Set(rows.map((r) => r.exam_room).filter(Boolean))).sort(),
      };
    },

    async upsertStudent(input) {
      const { data, error } = await supabase.rpc("admin_upsert_student", {
        p_id: input.id ?? null,
        p_nis: input.nis,
        p_full_name: input.full_name,
        p_class_name: input.class_name,
        p_exam_room: input.exam_room,
        p_pin: input.pin ?? null,
        p_is_active: input.is_active,
      });
      return unwrap(data as Student | null, error, "Gagal menyimpan data siswa.");
    },

    async importStudents(rows) {
      const { data, error } = await supabase.rpc("admin_import_students", {
        p_students: rows,
      });
      return unwrap(
        data as { inserted: number; updated: number } | null,
        error,
        "Gagal mengimpor siswa."
      );
    },

    async deleteStudent(studentId) {
      const { error } = await supabase.from("students").delete().eq("id", studentId);
      if (error) throw new Error(error.message);
    },

    async assignStudentsRoom(studentIds, examRoom) {
      const { data, error } = await supabase.rpc("admin_assign_students_room", {
        p_student_ids: studentIds,
        p_exam_room: examRoom,
      });
      return Number(unwrap(data as number | null, error, "Gagal menugaskan ruang siswa."));
    },

    async resetDeviceLock({ studentId, className, examRoom }) {
      const { data, error } = await supabase.rpc("staff_reset_device_lock", {
        p_student_id: studentId ?? null,
        p_class_name: className ?? null,
        p_exam_room: examRoom ?? null,
      });
      return Number(unwrap(data as number | null, error, "Gagal mereset perangkat siswa."));
    },

    async getStudentCards({ className, examRoom, search }) {
      const { data, error } = await supabase.rpc("staff_get_student_cards", {
        p_class_name: className ?? null,
        p_exam_room: examRoom ?? null,
        p_search: search ?? null,
      });
      return unwrap(data as StudentCard[] | null, error, "Gagal memuat kartu peserta.");
    },

    async listExams() {
      const { data, error } = await supabase
        .from("exams")
        .select("*, questions(weight)")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      const rows = (data as (Exam & { questions?: { weight: number }[] })[]) ?? [];
      return rows.map(({ questions, ...rest }) => {
        const qList = Array.isArray(questions) ? questions : [];
        const firstWeight = qList.length > 0 ? Number(qList[0]?.weight) : NaN;
        const resolvedWeight =
          Number.isFinite(firstWeight) && firstWeight > 0
            ? firstWeight
            : (readSavedExamWeight(rest.id) ?? 1);
        return {
          ...rest,
          question_count: qList.length,
          default_question_weight: resolvedWeight,
        };
      });
    },

    async upsertExam(input, actorId) {
      const { id, default_question_weight, ...rest } = input;
      const questionWeight = Math.max(0.1, Number(default_question_weight) || 1);

      if (id) {
        const { data, error } = await supabase
          .from("exams")
          .update(rest)
          .eq("id", id)
          .select("*")
          .single();
        const saved = unwrap(data as Exam | null, error, "Gagal memperbarui ujian.");
        saveExamWeight(saved.id, questionWeight);
        const { error: weightErr } = await supabase
          .from("questions")
          .update({ weight: questionWeight })
          .eq("exam_id", saved.id);
        if (weightErr) throw new Error(weightErr.message);
        return { ...saved, default_question_weight: questionWeight };
      }

      const { data, error } = await supabase
        .from("exams")
        .insert({ ...rest, created_by: actorId })
        .select("*")
        .single();
      const saved = unwrap(data as Exam | null, error, "Gagal membuat ujian.");
      saveExamWeight(saved.id, questionWeight);
      return { ...saved, default_question_weight: questionWeight };
    },

    async duplicateExam(examId) {
      const { data, error } = await supabase.rpc("admin_duplicate_exam", {
        p_exam_id: examId,
      });
      const cloned = unwrap(data as Exam | null, error, "Gagal menduplikasi paket ujian.");
      const srcWeight = readSavedExamWeight(examId);
      if (cloned.id && srcWeight) {
        saveExamWeight(cloned.id, srcWeight);
        return { ...cloned, default_question_weight: srcWeight };
      }
      return cloned;
    },

    async deleteExam(examId) {
      const { error } = await supabase.from("exams").delete().eq("id", examId);
      if (error) throw new Error(error.message);
    },

    async listQuestions(examId) {
      const { data, error } = await supabase
        .from("questions")
        .select("*")
        .eq("exam_id", examId)
        .order("order_index", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      return (data as Question[]) ?? [];
    },

    async upsertQuestion(input) {
      if (input.id) {
        const { id, ...rest } = input;
        const { data, error } = await supabase
          .from("questions")
          .update(rest)
          .eq("id", id)
          .select("*")
          .single();
        return unwrap(data as Question | null, error, "Gagal memperbarui soal.");
      }

      const { id: _omit, ...rest } = input;
      const { data, error } = await supabase
        .from("questions")
        .insert(rest)
        .select("*")
        .single();
      return unwrap(data as Question | null, error, "Gagal menambah soal.");
    },

    async importQuestions(examId, items) {
      if (items.length === 0) return 0;
      const payload = items.map((item, idx) => ({
        ...item,
        exam_id: examId,
        order_index: item.order_index || idx + 1,
      }));
      const { error } = await supabase.from("questions").insert(payload);
      if (error) throw new Error(error.message);
      return items.length;
    },

    async deleteQuestion(questionId) {
      const { error } = await supabase.from("questions").delete().eq("id", questionId);
      if (error) throw new Error(error.message);
    },

    async listAttempts({ page, pageSize, examId, status, search, sortBy = "submitted_desc" }) {
      let matchingStudentIds: string[] | null = null;
      if (search?.trim()) {
        const term = search.trim();
        const { data: stuMatches, error: stuErr } = await supabase
          .from("students")
          .select("id")
          .or(`nis.ilike.%${term}%,full_name.ilike.%${term}%`)
          .limit(200);
        if (stuErr) throw new Error(stuErr.message);
        matchingStudentIds = ((stuMatches as { id: string }[]) ?? []).map((s) => s.id);
        if (matchingStudentIds.length === 0) {
          return { data: [], total: 0, page, pageSize };
        }
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      let query = supabase
        .from("exam_attempts")
        .select(
          "*, students(nis, full_name, class_name, exam_room), exams(title, subject)",
          { count: "exact" }
        );

      switch (sortBy) {
        case "score_desc":
          query = query
            .order("score", { ascending: false })
            .order("submitted_at", { ascending: false, nullsFirst: false });
          break;
        case "score_asc":
          query = query
            .order("score", { ascending: true })
            .order("submitted_at", { ascending: false, nullsFirst: false });
          break;
        case "violations_desc":
          query = query
            .order("violation_count", { ascending: false })
            .order("submitted_at", { ascending: false, nullsFirst: false });
          break;
        case "submitted_desc":
        default:
          query = query.order("submitted_at", { ascending: false, nullsFirst: false });
          break;
      }

      query = query.range(from, to);

      if (examId) query = query.eq("exam_id", examId);
      if (status) query = query.eq("status", status);
      if (matchingStudentIds) query = query.in("student_id", matchingStudentIds);

      const { data, count, error } = await query;
      if (error) throw new Error(error.message);

      const rows = (data as unknown as (ExamAttempt & {
        students?: ExamAttempt["student"];
        exams?: ExamAttempt["exam"];
      })[]) ?? [];

      return {
        data: rows.map(({ students, exams, ...rest }) => ({
          ...rest,
          student: students,
          exam: exams,
        })),
        total: count ?? 0,
        page,
        pageSize,
      };
    },

    async deleteAttempt(attemptId) {
      const { error } = await supabase.from("exam_attempts").delete().eq("id", attemptId);
      if (error) throw new Error(error.message);
    },

    async reopenAttempt(attemptId, extraMinutes = 0) {
      const { data, error } = await supabase.rpc("staff_reopen_attempt", {
        p_attempt_id: attemptId,
        p_extra_minutes: extraMinutes,
      });
      return unwrap(
        data as {
          id: string;
          status: "in_progress";
          started_at: string;
          extra_minutes: number;
        } | null,
        error,
        "Gagal membuka kembali sesi ujian siswa."
      );
    },

    async gradeEssayScores(attemptId, manualScores) {
      const { data, error } = await supabase.rpc("admin_grade_essay_scores", {
        p_attempt_id: attemptId,
        p_manual_scores: manualScores,
      });
      return unwrap(
        data as { score: number; correct_count: number; total_questions: number } | null,
        error,
        "Gagal menyimpan koreksi esai."
      );
    },

    async getItemAnalysis(examId) {
      const { data, error } = await supabase.rpc("admin_get_item_analysis", {
        p_exam_id: examId,
      });
      return unwrap(data as ItemAnalysisResult | null, error, "Gagal menghitung analisis soal.");
    },

    async listViolations({ page, pageSize, examId, violationType }) {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      let query = supabase
        .from("violations")
        .select(
          "*, students(nis, full_name, class_name), exams(title)",
          { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);

      if (examId) query = query.eq("exam_id", examId);
      if (violationType) query = query.eq("violation_type", violationType);

      const { data, count, error } = await query;
      if (error) throw new Error(error.message);

      const rows = (data as unknown as (Violation & {
        students?: { nis: string; full_name: string; class_name: string };
        exams?: { title: string };
      })[]) ?? [];

      return {
        data: rows.map(({ students, exams, ...rest }) => ({
          ...rest,
          nis: students?.nis ?? "-",
          student_name: students?.full_name ?? "Siswa",
          class_name: students?.class_name ?? "-",
          exam_title: exams?.title ?? "-",
        })),
        total: count ?? 0,
        page,
        pageSize,
      };
    },

    async clearViolations() {
      const { error } = await supabase
        .from("violations")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw new Error(error.message);
    },

    subscribeViolations(onViolation) {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const triggerThrottled = () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          onViolation();
        }, 5000);
      };

      const channel = supabase
        .channel("violations-throttled")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "violations" },
          triggerThrottled
        )
        .subscribe();

      return () => {
        if (timer) clearTimeout(timer);
        void supabase.removeChannel(channel);
      };
    },
  };
}

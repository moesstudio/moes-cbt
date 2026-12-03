import type {
  Exam,
  ExamAttempt,
  ItemAnalysisResult,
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
import type {
  AttemptQueryParams,
  CbtDataService,
  StudentQueryParams,
  UpsertExamInput,
  UpsertQuestionInput,
  UpsertStudentInput,
  ViolationQueryParams,
} from "./cbtService";

const LOCAL_STAFF_TOKEN_KEY = "moes_cbt_local_staff_token";

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(LOCAL_STAFF_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(LOCAL_STAFF_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(LOCAL_STAFF_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

/**
 * CbtDataService backed by the offline Rust local LAN server (`/api/*`).
 */
export function createLocalServerDataService(apiBaseUrl = "/api"): CbtDataService {
  const base = apiBaseUrl.replace(/\/+$/, "");

  async function request<T>(
    path: string,
    options: RequestInit & { auth?: boolean } = {}
  ): Promise<T> {
    const { auth = false, headers: customHeaders, ...rest } = options;
    const headers = new Headers(customHeaders);
    if (rest.body && typeof rest.body === "string" && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (auth) {
      const token = readStoredToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    }

    const res = await fetch(`${base}${path}`, {
      ...rest,
      headers,
    });

    if (res.status === 401 && auth) {
      writeStoredToken(null);
    }

    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const errObj = parsed as { error?: string; message?: string } | null;
      throw new Error(errObj?.error || errObj?.message || res.statusText || `HTTP ${res.status}`);
    }

    return parsed as T;
  }

  return {
    isDemo: false,

    async getSchoolSettings(): Promise<SchoolSettings> {
      return request<SchoolSettings>("/settings");
    },

    async updateSchoolSettings(patch: Partial<SchoolSettings>): Promise<SchoolSettings> {
      return request<SchoolSettings>("/settings", {
        method: "PATCH",
        auth: true,
        body: JSON.stringify(patch),
      });
    },

    async uploadMedia(blob: Blob, pathHint: string): Promise<string> {
      const res = await request<{ url: string }>("/media", {
        method: "POST",
        auth: true,
        headers: {
          "Content-Type": blob.type || "application/octet-stream",
          "X-Filename": encodeURIComponent(pathHint || "upload.webp"),
        },
        body: blob,
      });
      return res.url;
    },

    async verifyStudentLogin(
      nis: string,
      pin: string,
      deviceToken?: string | null
    ): Promise<StudentSession> {
      return request<StudentSession>("/student/login", {
        method: "POST",
        body: JSON.stringify({ nis, pin, device_token: deviceToken ?? null }),
      });
    },

    async logoutStudentSession(studentId: string, sessionToken: string): Promise<boolean> {
      const res = await request<{ ok: boolean }>("/student/logout", {
        method: "POST",
        body: JSON.stringify({ student_id: studentId, session_token: sessionToken }),
      });
      return Boolean(res.ok);
    },

    async getStudentExams(
      studentId: string,
      sessionToken: string
    ): Promise<StudentExamListItem[]> {
      return request<StudentExamListItem[]>("/student/exams", {
        method: "POST",
        body: JSON.stringify({ student_id: studentId, session_token: sessionToken }),
      });
    },

    async startOrResumeExam(
      studentId: string,
      sessionToken: string,
      examId: string,
      token?: string | null
    ): Promise<StartExamPayload> {
      return request<StartExamPayload>("/student/exams/start", {
        method: "POST",
        body: JSON.stringify({
          student_id: studentId,
          session_token: sessionToken,
          exam_id: examId,
          token: token ?? null,
        }),
      });
    },

    async saveStudentAnswer(
      attemptId: string,
      studentId: string,
      sessionToken: string,
      answers: Record<string, string>
    ): Promise<{ saved: boolean; server_now: string }> {
      return request<{ saved: boolean; server_now: string }>("/student/attempts/save", {
        method: "POST",
        body: JSON.stringify({
          attempt_id: attemptId,
          student_id: studentId,
          session_token: sessionToken,
          answers,
        }),
      });
    },

    async submitExamAttempt(
      attemptId: string,
      studentId: string,
      sessionToken: string,
      answers?: Record<string, string> | null,
      status: "submitted" | "disqualified" = "submitted"
    ): Promise<SubmitExamResult> {
      return request<SubmitExamResult>("/student/attempts/submit", {
        method: "POST",
        body: JSON.stringify({
          attempt_id: attemptId,
          student_id: studentId,
          session_token: sessionToken,
          answers: answers ?? null,
          status,
        }),
      });
    },

    async logExamViolation(
      attemptId: string,
      studentId: string,
      sessionToken: string,
      violationType: string,
      details: string,
      latestAnswers?: Record<string, string> | null
    ) {
      return request<{
        ignored?: boolean;
        violation_count?: number;
        max_violations?: number;
        auto_submitted?: boolean;
      }>("/student/violations", {
        method: "POST",
        body: JSON.stringify({
          attempt_id: attemptId,
          student_id: studentId,
          session_token: sessionToken,
          violation_type: violationType,
          details,
          latest_answers: latestAnswers ?? null,
        }),
      });
    },

    async loginStaff(email: string, password: string): Promise<StaffSession> {
      const session = await request<StaffSession>("/staff/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      writeStoredToken(session.access_token);
      return session;
    },

    async restoreStaffSession(): Promise<StaffSession | null> {
      const token = readStoredToken();
      if (!token) return null;
      try {
        return await request<StaffSession>("/staff/me", { auth: true });
      } catch {
        writeStoredToken(null);
        return null;
      }
    },

    async logoutStaff(): Promise<void> {
      try {
        if (readStoredToken()) {
          await request<{ ok: boolean }>("/staff/logout", { method: "POST", auth: true });
        }
      } catch {
        // ignore logout network errors
      } finally {
        writeStoredToken(null);
      }
    },

    async changeStaffPassword(newPassword: string): Promise<void> {
      await request<{ ok: boolean }>("/staff/change-password", {
        method: "POST",
        auth: true,
        body: JSON.stringify({ new_password: newPassword }),
      });
    },

    async listStaffProfiles(): Promise<StaffProfile[]> {
      return request<StaffProfile[]>("/admin/staff", { auth: true });
    },

    async toggleStaffActive(
      staffId: string,
      isActive: boolean,
      actorId: string
    ): Promise<boolean> {
      const res = await request<{ ok: boolean }>(
        `/admin/staff/${encodeURIComponent(staffId)}/active`,
        {
          method: "PATCH",
          auth: true,
          body: JSON.stringify({ is_active: isActive, actor_id: actorId }),
        }
      );
      return Boolean(res.ok);
    },

    async updateStaffRole(
      staffId: string,
      role: StaffRole,
      actorId: string
    ): Promise<boolean> {
      const res = await request<{ ok: boolean }>(
        `/admin/staff/${encodeURIComponent(staffId)}/role`,
        {
          method: "PATCH",
          auth: true,
          body: JSON.stringify({ role, actor_id: actorId }),
        }
      );
      return Boolean(res.ok);
    },

    async getOverviewStats(): Promise<OverviewStats> {
      return request<OverviewStats>("/admin/overview", { auth: true });
    },

    async listStudents(params: StudentQueryParams): Promise<PaginatedResult<Student>> {
      const qs = buildQuery({
        page: params.page,
        pageSize: params.pageSize,
        search: params.search,
        className: params.className,
        examRoom: params.examRoom,
        sortBy: params.sortBy,
      });
      return request<PaginatedResult<Student>>(`/admin/students${qs}`, { auth: true });
    },

    async listDistinctClassesAndRooms(): Promise<{ classes: string[]; rooms: string[] }> {
      return request<{ classes: string[]; rooms: string[] }>("/admin/students/meta", {
        auth: true,
      });
    },

    async upsertStudent(input: UpsertStudentInput): Promise<Student> {
      return request<Student>("/admin/students/upsert", {
        method: "POST",
        auth: true,
        body: JSON.stringify(input),
      });
    },

    async importStudents(
      rows: ImportedStudentRow[]
    ): Promise<{ inserted: number; updated: number }> {
      return request<{ inserted: number; updated: number }>("/admin/students/import", {
        method: "POST",
        auth: true,
        body: JSON.stringify({ rows }),
      });
    },

    async deleteStudent(studentId: string): Promise<void> {
      await request<{ ok: boolean }>(`/admin/students/${encodeURIComponent(studentId)}`, {
        method: "DELETE",
        auth: true,
      });
    },

    async assignStudentsRoom(studentIds: string[], examRoom: string): Promise<number> {
      const res = await request<{ count: number }>("/admin/students/assign-room", {
        method: "POST",
        auth: true,
        body: JSON.stringify({ student_ids: studentIds, exam_room: examRoom }),
      });
      return res.count;
    },

    async resetDeviceLock(params: {
      studentId?: string;
      className?: string;
      examRoom?: string;
    }): Promise<number> {
      const res = await request<{ count: number }>("/admin/students/reset-device", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          student_id: params.studentId ?? null,
          class_name: params.className ?? null,
          exam_room: params.examRoom ?? null,
        }),
      });
      return res.count;
    },

    async getStudentCards(params: {
      className?: string;
      examRoom?: string;
      search?: string;
    }): Promise<StudentCard[]> {
      const qs = buildQuery({
        className: params.className,
        examRoom: params.examRoom,
        search: params.search,
      });
      return request<StudentCard[]>(`/admin/students/cards${qs}`, { auth: true });
    },

    async listExams(): Promise<Exam[]> {
      return request<Exam[]>("/admin/exams", { auth: true });
    },

    async upsertExam(input: UpsertExamInput, actorId: string): Promise<Exam> {
      return request<Exam>("/admin/exams/upsert", {
        method: "POST",
        auth: true,
        body: JSON.stringify({ ...input, actor_id: actorId }),
      });
    },

    async duplicateExam(examId: string): Promise<Exam> {
      return request<Exam>(`/admin/exams/${encodeURIComponent(examId)}/duplicate`, {
        method: "POST",
        auth: true,
      });
    },

    async deleteExam(examId: string): Promise<void> {
      await request<{ ok: boolean }>(`/admin/exams/${encodeURIComponent(examId)}`, {
        method: "DELETE",
        auth: true,
      });
    },

    async listQuestions(examId: string): Promise<Question[]> {
      return request<Question[]>(`/admin/exams/${encodeURIComponent(examId)}/questions`, {
        auth: true,
      });
    },

    async upsertQuestion(input: UpsertQuestionInput): Promise<Question> {
      return request<Question>("/admin/questions/upsert", {
        method: "POST",
        auth: true,
        body: JSON.stringify(input),
      });
    },

    async importQuestions(
      examId: string,
      items: Omit<UpsertQuestionInput, "exam_id" | "id">[]
    ): Promise<number> {
      const res = await request<{ count: number }>(
        `/admin/exams/${encodeURIComponent(examId)}/questions/import`,
        {
          method: "POST",
          auth: true,
          body: JSON.stringify({ items }),
        }
      );
      return res.count;
    },

    async deleteQuestion(questionId: string): Promise<void> {
      await request<{ ok: boolean }>(`/admin/questions/${encodeURIComponent(questionId)}`, {
        method: "DELETE",
        auth: true,
      });
    },

    async listAttempts(params: AttemptQueryParams): Promise<PaginatedResult<ExamAttempt>> {
      const qs = buildQuery({
        page: params.page,
        pageSize: params.pageSize,
        examId: params.examId,
        status: params.status,
        search: params.search,
        sortBy: params.sortBy,
      });
      return request<PaginatedResult<ExamAttempt>>(`/admin/attempts${qs}`, { auth: true });
    },

    async deleteAttempt(attemptId: string): Promise<void> {
      await request<{ ok: boolean }>(`/admin/attempts/${encodeURIComponent(attemptId)}`, {
        method: "DELETE",
        auth: true,
      });
    },

    async reopenAttempt(
      attemptId: string,
      extraMinutes = 0
    ): Promise<{
      id: string;
      status: "in_progress";
      started_at: string;
      extra_minutes: number;
    }> {
      return request(`/admin/attempts/${encodeURIComponent(attemptId)}/reopen`, {
        method: "POST",
        auth: true,
        body: JSON.stringify({ extra_minutes: extraMinutes }),
      });
    },

    async gradeEssayScores(
      attemptId: string,
      manualScores: Record<string, number>
    ): Promise<{ score: number; correct_count: number; total_questions: number }> {
      return request(`/admin/attempts/${encodeURIComponent(attemptId)}/grade-essay`, {
        method: "POST",
        auth: true,
        body: JSON.stringify({ manual_scores: manualScores }),
      });
    },

    async getItemAnalysis(examId: string): Promise<ItemAnalysisResult> {
      return request<ItemAnalysisResult>(
        `/admin/exams/${encodeURIComponent(examId)}/analysis`,
        { auth: true }
      );
    },

    async listViolations(params: ViolationQueryParams): Promise<PaginatedResult<Violation>> {
      const qs = buildQuery({
        page: params.page,
        pageSize: params.pageSize,
        examId: params.examId,
        violationType: params.violationType,
      });
      return request<PaginatedResult<Violation>>(`/admin/violations${qs}`, { auth: true });
    },

    async clearViolations(): Promise<void> {
      await request<{ ok: boolean }>("/admin/violations", {
        method: "DELETE",
        auth: true,
      });
    },

    subscribeViolations(onViolation: () => void): () => void {
      const token = readStoredToken();
      if (!token || typeof EventSource === "undefined") {
        return () => {};
      }
      const url = `${base}/admin/violations/stream?token=${encodeURIComponent(token)}`;
      const es = new EventSource(url);
      es.addEventListener("violation", () => onViolation());
      return () => {
        es.close();
      };
    },
  };
}

import JSZip from "jszip";
import * as XLSX from "xlsx";
import type {
  ExamAttempt,
  ItemAnalysisResult,
  Question,
  QuestionType,
  Student,
} from "../types/cbt";
import { compressImageToWebp } from "./media";

export interface ImportedStudentRow {
  nis: string;
  full_name: string;
  class_name: string;
  exam_room: string;
  pin: string;
  is_active: boolean;
}

export type ImportedQuestionInput = Omit<Question, "id" | "exam_id" | "created_at">;

export async function parseExcelStudents(file: File): Promise<ImportedStudentRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const result: ImportedStudentRow[] = [];
  for (const r of rows) {
    const norm: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      norm[k.trim().toLowerCase()] = String(v ?? "").trim();
    }
    const nis = norm["nis"] || norm["nomor induk"] || "";
    const fullName = norm["nama"] || norm["nama lengkap"] || norm["full_name"] || "";
    const className = norm["kelas"] || norm["class"] || norm["class_name"] || "";
    const examRoom = norm["ruang"] || norm["ruang ujian"] || norm["exam_room"] || "";
    const pin = norm["pin"] || norm["password"] || norm["kode akses"] || "123456";
    const activeRaw = (norm["aktif"] || norm["status"] || "ya").toLowerCase();
    const isActive = !["tidak", "nonaktif", "false", "0", "no"].includes(activeRaw);

    if (nis && fullName && className) {
      result.push({
        nis,
        full_name: fullName,
        class_name: className,
        exam_room: examRoom,
        pin,
        is_active: isActive,
      });
    }
  }
  return result;
}

export function downloadStudentTemplateExcel(): void {
  const rows = [
    { NIS: "2026101", "Nama Lengkap": "Contoh Siswa Pertama", Kelas: "XII IPA 1", Ruang: "Ruang 01", PIN: "123456", Aktif: "Ya" },
    { NIS: "2026102", "Nama Lengkap": "Contoh Siswa Kedua", Kelas: "XII IPA 2", Ruang: "Ruang 02", PIN: "654321", Aktif: "Ya" },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Template Siswa");
  XLSX.writeFile(wb, "template-siswa-moes-cbt.xlsx");
}

export function exportStudentsToExcel(students: Student[]): void {
  const rows = students.map((s, idx) => ({
    No: idx + 1,
    NIS: s.nis,
    "Nama Lengkap": s.full_name,
    Kelas: s.class_name,
    Ruang: s.exam_room || "-",
    Status: s.is_active ? "Aktif" : "Nonaktif",
    "Status Perangkat": s.active_session_token ? "Terkunci di Perangkat" : "Bebas",
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Daftar Siswa");
  XLSX.writeFile(wb, "daftar-siswa-moes-cbt.xlsx");
}

export function exportScoresToExcel(
  examTitle: string,
  attempts: ExamAttempt[]
): void {
  const rows = attempts.map((a, idx) => ({
    No: idx + 1,
    NIS: a.student?.nis ?? "-",
    "Nama Siswa": a.student?.full_name ?? "-",
    Kelas: a.student?.class_name ?? "-",
    Ujian: a.exam?.title ?? examTitle,
    Status: a.status,
    Benar: a.correct_count,
    "Total Soal": a.total_questions,
    Pelanggaran: a.violation_count,
    "Nilai Akhir": a.score,
    "Waktu Submit": a.submitted_at ? new Date(a.submitted_at).toLocaleString("id-ID") : "-",
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Rekap Nilai");
  XLSX.writeFile(wb, `nilai-${examTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`);
}

export function exportItemAnalysisToExcel(
  examTitle: string,
  analysis: ItemAnalysisResult
): void {
  const rows = analysis.items.map((item, idx) => {
    const pct =
      analysis.total_attempts > 0
        ? Math.round((item.correct_count / analysis.total_attempts) * 1000) / 10
        : 0;
    const level = pct >= 70 ? "Mudah" : pct >= 35 ? "Sedang" : "Sukar";
    return {
      No: idx + 1,
      Tipe: item.question_type,
      "Ringkasan Soal": item.question_text.replace(/<[^>]+>/g, "").slice(0, 80),
      Kunci: item.correct_option || "-",
      Bobot: item.weight,
      Terjawab: item.answered_count,
      Benar: item.correct_count,
      "Persentase Benar (%)": pct,
      "Tingkat Kesukaran": level,
      "Opsi A": item.option_counts.A,
      "Opsi B": item.option_counts.B,
      "Opsi C": item.option_counts.C,
      "Opsi D": item.option_counts.D,
      "Opsi E": item.option_counts.E,
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Analisis Soal");
  XLSX.writeFile(wb, `analisis-soal-${examTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`);
}

function normalizeQuestionType(raw: string): QuestionType {
  const val = raw.trim().toLowerCase();
  if (val === "multiple_choice" || val === "pg kompleks" || val === "pgk") return "multiple_choice";
  if (val === "short_answer" || val === "isian" || val === "isian singkat") return "short_answer";
  if (val === "essay" || val === "uraian") return "essay";
  if (val === "essay_no_input" || val === "uraian kertas") return "essay_no_input";
  return "single_choice";
}

export async function parseExcelQuestions(file: File): Promise<ImportedQuestionInput[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const out: ImportedQuestionInput[] = [];
  rows.forEach((r, idx) => {
    const norm: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      norm[k.trim().toLowerCase()] = String(v ?? "").trim();
    }
    const text = norm["soal"] || norm["pertanyaan"] || norm["question_text"] || "";
    if (!text) return;

    const weightRaw = Number(norm["bobot"] || norm["weight"] || 1);
    out.push({
      question_type: normalizeQuestionType(norm["tipe"] || norm["question_type"] || "single_choice"),
      question_text: text,
      question_image_url: "",
      option_a: norm["a"] || norm["opsi a"] || norm["option_a"] || "",
      option_b: norm["b"] || norm["opsi b"] || norm["option_b"] || "",
      option_c: norm["c"] || norm["opsi c"] || norm["option_c"] || "",
      option_d: norm["d"] || norm["opsi d"] || norm["option_d"] || "",
      option_e: norm["e"] || norm["opsi e"] || norm["option_e"] || "",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: norm["kunci"] || norm["correct_option"] || "",
      weight: Number.isFinite(weightRaw) && weightRaw > 0 ? weightRaw : 1,
      order_index: idx + 1,
    });
  });

  return out;
}

export async function parseDocxQuestions(
  file: File,
  uploadImage: (blob: Blob, filename: string) => Promise<string>
): Promise<ImportedQuestionInput[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docXml = await zip.file("word/document.xml")?.async("string");
  if (!docXml) {
    throw new Error("File Word tidak valid (word/document.xml tidak ditemukan).");
  }

  const relsXml = await zip.file("word/_rels/document.xml.rels")?.async("string");
  const relMap = new Map<string, string>();
  if (relsXml) {
    const relDoc = new DOMParser().parseFromString(relsXml, "application/xml");
    for (const rel of Array.from(relDoc.getElementsByTagName("Relationship"))) {
      const id = rel.getAttribute("Id");
      const target = rel.getAttribute("Target");
      if (id && target) {
        const cleanPath = target.startsWith("/")
          ? target.slice(1)
          : target.startsWith("word/")
            ? target
            : `word/${target}`;
        relMap.set(id, cleanPath);
      }
    }
  }

  const uploadedCache = new Map<string, string>();
  async function resolveImageUrl(rId: string): Promise<string> {
    if (uploadedCache.has(rId)) return uploadedCache.get(rId)!;
    const mediaPath = relMap.get(rId);
    if (!mediaPath) return "";
    const entry = zip.file(mediaPath);
    if (!entry) return "";
    const rawBlob = await entry.async("blob");
    const webpBlob = await compressImageToWebp(rawBlob).catch(() => rawBlob);
    const url = await uploadImage(webpBlob, `${rId}.webp`);
    uploadedCache.set(rId, url);
    return url;
  }

  const xmlDoc = new DOMParser().parseFromString(docXml, "application/xml");
  const paragraphs = Array.from(xmlDoc.getElementsByTagName("w:p"));

  interface DocLine {
    text: string;
    images: string[];
  }

  const lines: DocLine[] = [];
  for (const p of paragraphs) {
    const textNodes = Array.from(p.getElementsByTagName("w:t"));
    const text = textNodes.map((n) => n.textContent ?? "").join("").trim();

    const blips = Array.from(p.getElementsByTagName("a:blip"));
    const images: string[] = [];
    for (const blip of blips) {
      const rId = blip.getAttribute("r:embed");
      if (rId) {
        const url = await resolveImageUrl(rId);
        if (url) images.push(url);
      }
    }

    if (text || images.length > 0) {
      lines.push({ text, images });
    }
  }

  const questions: ImportedQuestionInput[] = [];
  let current: ImportedQuestionInput | null = null;
  let activeTarget: "question" | "A" | "B" | "C" | "D" | "E" = "question";

  const pushCurrent = () => {
    if (current && (current.question_text.trim() || current.question_image_url)) {
      current.question_text = current.question_text.trim();
      questions.push(current);
    }
  };

  for (const line of lines) {
    const t = line.text;
    const qMatch = t.match(/^(\d+)[.)]\s*(.*)$/);
    const optMatch = t.match(/^([A-Ea-e])[.)]\s*(.*)$/);
    const keyMatch = t.match(/^KUNCI\s*:\s*(.*)$/i);
    const weightMatch = t.match(/^BOBOT\s*:\s*([\d.]+)/i);
    const typeMatch = t.match(/^TIPE\s*:\s*(.+)$/i);

    if (qMatch) {
      pushCurrent();
      current = {
        question_type: "single_choice",
        question_text: qMatch[2] || "",
        question_image_url: line.images[0] || "",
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
        weight: 1,
        order_index: questions.length + 1,
      };
      activeTarget = "question";
      continue;
    }

    if (!current) continue;

    if (optMatch) {
      const letter = optMatch[1].toUpperCase() as "A" | "B" | "C" | "D" | "E";
      const key = `option_${letter.toLowerCase()}` as
        | "option_a"
        | "option_b"
        | "option_c"
        | "option_d"
        | "option_e";
      const imgKey = `${key}_image_url` as
        | "option_a_image_url"
        | "option_b_image_url"
        | "option_c_image_url"
        | "option_d_image_url"
        | "option_e_image_url";

      current[key] = optMatch[2].trim();
      if (line.images[0]) current[imgKey] = line.images[0];
      activeTarget = letter;
    } else if (keyMatch) {
      current.correct_option = keyMatch[1].trim();
    } else if (weightMatch) {
      const w = Number(weightMatch[1]);
      if (Number.isFinite(w) && w > 0) current.weight = w;
    } else if (typeMatch) {
      current.question_type = normalizeQuestionType(typeMatch[1]);
    } else {
      if (activeTarget === "question") {
        if (t) current.question_text = [current.question_text, t].filter(Boolean).join("\n");
        if (line.images[0] && !current.question_image_url) {
          current.question_image_url = line.images[0];
        }
      } else {
        const key = `option_${activeTarget.toLowerCase()}` as
          | "option_a"
          | "option_b"
          | "option_c"
          | "option_d"
          | "option_e";
        const imgKey = `${key}_image_url` as
          | "option_a_image_url"
          | "option_b_image_url"
          | "option_c_image_url"
          | "option_d_image_url"
          | "option_e_image_url";
        if (t) current[key] = [current[key], t].filter(Boolean).join(" ");
        if (line.images[0] && !current[imgKey]) current[imgKey] = line.images[0];
      }
    }
  }

  pushCurrent();
  return questions;
}

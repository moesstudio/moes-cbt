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

export function generateRandomPin(length = 6): string {
  const digits = "0123456789";
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = String((bytes[0] % 9) + 1);
  for (let i = 1; i < length; i++) {
    out += digits[bytes[i] % 10];
  }
  return out;
}

export async function parseExcelStudents(
  file: File,
  options?: { autoGeneratePin?: boolean }
): Promise<ImportedStudentRow[]> {
  const autoGeneratePin = options?.autoGeneratePin ?? true;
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
    const rawPin = norm["pin"] || norm["password"] || norm["kode akses"] || "";
    const pin =
      !rawPin || ["auto", "acak", "random"].includes(rawPin.toLowerCase())
        ? autoGeneratePin
          ? generateRandomPin(6)
          : "123456"
        : rawPin;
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

function buildStudentTemplateSheets(): {
  templateSheet: XLSX.WorkSheet;
  guideSheet: XLSX.WorkSheet;
} {
  const rows = [
    {
      NIS: "2026101",
      "Nama Lengkap": "Contoh Siswa Pertama",
      Kelas: "XII IPA 1",
      Ruang: "Ruang 01",
      PIN: generateRandomPin(6),
      Aktif: "Ya",
    },
    {
      NIS: "2026102",
      "Nama Lengkap": "Contoh Siswa Kedua",
      Kelas: "XII IPA 2",
      Ruang: "Ruang 02",
      PIN: generateRandomPin(6),
      Aktif: "Ya",
    },
  ];
  const templateSheet = XLSX.utils.json_to_sheet(rows);
  for (let rowNum = 4; rowNum <= 103; rowNum++) {
    templateSheet[`E${rowNum}`] = {
      t: "s",
      f: `IF(A${rowNum}="","",TEXT(RANDBETWEEN(100000,999999),"000000"))`,
      v: "",
    };
    templateSheet[`F${rowNum}`] = {
      t: "s",
      f: `IF(A${rowNum}="","","Ya")`,
      v: "",
    };
  }
  templateSheet["!ref"] = "A1:F103";
  templateSheet["!cols"] = [
    { wch: 16 },
    { wch: 30 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
  ];

  const guideRows = [
    {
      Kolom: "NIS",
      Wajib: "Ya",
      Keterangan: "Nomor Induk Siswa unik. Digunakan sebagai ID login peserta.",
    },
    {
      Kolom: "Nama Lengkap",
      Wajib: "Ya",
      Keterangan: "Nama lengkap peserta ujian sesuai daftar hadir.",
    },
    {
      Kolom: "Kelas",
      Wajib: "Ya",
      Keterangan: "Nama kelas peserta (contoh: XII IPA 1).",
    },
    {
      Kolom: "Ruang",
      Wajib: "Opsional",
      Keterangan: "Nama ruang ujian (contoh: Ruang 01 / Lab Komputer A).",
    },
    {
      Kolom: "PIN",
      Wajib: "Otomatis / Opsional",
      Keterangan:
        "Baris 4–103 berisi rumus pembuat PIN 6 digit otomatis saat NIS diisi (salin lalu Paste Values di Excel agar PIN tidak berubah lagi), atau isi AUTO / kosongkan agar Moes CBT membuat PIN acak 6 digit saat import.",
    },
    {
      Kolom: "Aktif",
      Wajib: "Opsional",
      Keterangan: "Isi Ya atau Tidak (default: Ya).",
    },
  ];
  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet["!cols"] = [{ wch: 18 }, { wch: 20 }, { wch: 80 }];

  return { templateSheet, guideSheet };
}

export function downloadStudentTemplateExcel(): void {
  const { templateSheet, guideSheet } = buildStudentTemplateSheets();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, templateSheet, "Template Siswa");
  XLSX.utils.book_append_sheet(wb, guideSheet, "Panduan & PIN");
  XLSX.writeFile(wb, "template-siswa-moes-cbt.xlsx");
}

export function exportStudentsToExcel(students: (Student & { pin?: string })[]): void {
  const rows =
    students.length > 0
      ? students.map((s) => ({
          NIS: s.nis,
          "Nama Lengkap": s.full_name,
          Kelas: s.class_name,
          Ruang: s.exam_room || "",
          PIN: s.pin ?? "",
          Aktif: s.is_active ? "Ya" : "Tidak",
          "Status Perangkat": s.active_session_token ? "Terkunci di Perangkat" : "Bebas",
        }))
      : [
          {
            NIS: "",
            "Nama Lengkap": "",
            Kelas: "",
            Ruang: "",
            PIN: "",
            Aktif: "",
            "Status Perangkat": "",
          },
        ];
  const ws = XLSX.utils.json_to_sheet(rows);
  if (students.length === 0) {
    ws["!ref"] = "A1:G1";
  }
  ws["!cols"] = [
    { wch: 16 },
    { wch: 30 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 22 },
  ];

  const { templateSheet, guideSheet } = buildStudentTemplateSheets();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Daftar Siswa");
  XLSX.utils.book_append_sheet(wb, templateSheet, "Template Import & PIN");
  XLSX.utils.book_append_sheet(wb, guideSheet, "Panduan & PIN");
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

interface TableRowInput {
  jenis: string;
  isi: string;
  imageUrl?: string;
  jawaban: string;
}

interface TableQuestionDraft {
  text: string;
  imageUrl: string;
  options: { text: string; imageUrl: string; isCorrect: boolean }[];
  rawAnswer: string;
  explicitType: QuestionType | null;
}

function isTruthyAnswerFlag(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  if (!clean) return false;
  if (["1", "benar", "true", "ya", "v", "x", "ok"].includes(clean)) return true;
  const num = Number(clean);
  return Number.isFinite(num) && num > 0;
}

function parseTableQuestionBlocks(
  rows: TableRowInput[],
  defaultWeight = 1
): ImportedQuestionInput[] {
  const safeWeight = Math.max(0.1, Number(defaultWeight) || 1);
  const out: ImportedQuestionInput[] = [];
  let draft: TableQuestionDraft | null = null;
  const letters = ["A", "B", "C", "D", "E"] as const;

  const flush = () => {
    if (!draft) return;
    if (!draft.text.trim() && !draft.imageUrl) {
      draft = null;
      return;
    }

    if (draft.options.length > 0) {
      const opts = draft.options.slice(0, 5);
      const correctLetters = opts
        .map((opt, idx) => (opt.isCorrect ? letters[idx] : null))
        .filter((x): x is (typeof letters)[number] => Boolean(x));

      out.push({
        question_type: correctLetters.length > 1 ? "multiple_choice" : "single_choice",
        question_text: draft.text.trim(),
        question_image_url: draft.imageUrl,
        option_a: opts[0]?.text ?? "",
        option_b: opts[1]?.text ?? "",
        option_c: opts[2]?.text ?? "",
        option_d: opts[3]?.text ?? "",
        option_e: opts[4]?.text ?? "",
        option_a_image_url: opts[0]?.imageUrl ?? "",
        option_b_image_url: opts[1]?.imageUrl ?? "",
        option_c_image_url: opts[2]?.imageUrl ?? "",
        option_d_image_url: opts[3]?.imageUrl ?? "",
        option_e_image_url: opts[4]?.imageUrl ?? "",
        correct_option: correctLetters.join(", "),
        weight: safeWeight,
        order_index: out.length + 1,
      });
    } else {
      const qType = draft.explicitType ?? (draft.rawAnswer ? "short_answer" : "essay");
      out.push({
        question_type: qType,
        question_text: draft.text.trim(),
        question_image_url: draft.imageUrl,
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
        correct_option: qType === "short_answer" ? draft.rawAnswer : "",
        weight: safeWeight,
        order_index: out.length + 1,
      });
    }
    draft = null;
  };

  for (const row of rows) {
    const jenis = row.jenis.trim().toUpperCase();
    const isi = row.isi.trim();
    const imageUrl = row.imageUrl ?? "";
    const jawaban = row.jawaban.trim();

    if (!jenis && !isi && !imageUrl) continue;

    if (jenis === "SOAL" || jenis === "PERTANYAAN") {
      flush();
      draft = {
        text: isi,
        imageUrl,
        options: [],
        rawAnswer: jawaban,
        explicitType: null,
      };
    } else if (jenis === "JAWABAN" || jenis === "OPSI" || jenis === "PILIHAN") {
      if (!draft) continue;
      if (!isi && !imageUrl) continue;
      draft.options.push({
        text: isi,
        imageUrl,
        isCorrect: isTruthyAnswerFlag(jawaban),
      });
    } else if (
      [
        "URAIAN",
        "ESSAY",
        "ESSAY_NO_INPUT",
        "URAIAN KERTAS",
        "ISIAN",
        "ISIAN SINGKAT",
        "SHORT_ANSWER",
      ].includes(jenis)
    ) {
      flush();
      let explicitType: QuestionType = "essay";
      if (jenis.includes("ISIAN") || jenis === "SHORT_ANSWER") {
        explicitType = "short_answer";
      } else if (jenis === "ESSAY_NO_INPUT" || jenis === "URAIAN KERTAS") {
        explicitType = "essay_no_input";
      }
      draft = {
        text: isi,
        imageUrl,
        options: [],
        rawAnswer: jawaban,
        explicitType,
      };
    }
  }

  flush();
  return out;
}

export async function parseExcelQuestions(
  file: File,
  defaultWeight = 1
): Promise<ImportedQuestionInput[]> {
  const safeWeight = Math.max(0.1, Number(defaultWeight) || 1);
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });

  // Detect standard table format: No | Jenis | Isi | Jawaban
  let headerIdx = -1;
  let jenisCol = -1;
  let isiCol = -1;
  let jawabanCol = -1;

  for (let r = 0; r < Math.min(25, matrix.length); r++) {
    const cells = matrix[r].map((c) => String(c ?? "").trim().toLowerCase());
    const jIdx = cells.findIndex((c) => c === "jenis");
    const iIdx = cells.findIndex((c) => c === "isi" || c === "teks" || c === "konten");
    if (jIdx !== -1 && iIdx !== -1) {
      headerIdx = r;
      jenisCol = jIdx;
      isiCol = iIdx;
      const ansIdx = cells.findIndex(
        (c) => c === "jawaban" || c === "kunci" || c === "benar"
      );
      jawabanCol = ansIdx !== -1 ? ansIdx : iIdx + 1;
      break;
    }
  }

  if (headerIdx !== -1) {
    const tableRows: TableRowInput[] = matrix.slice(headerIdx + 1).map((row) => ({
      jenis: String(row[jenisCol] ?? ""),
      isi: String(row[isiCol] ?? ""),
      jawaban: String(row[jawabanCol] ?? ""),
    }));
    return parseTableQuestionBlocks(tableRows, safeWeight);
  }

  // Fallback for legacy flat-column sheet (Soal | Tipe | A..E | Kunci)
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const out: ImportedQuestionInput[] = [];
  rows.forEach((r) => {
    const norm: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      norm[k.trim().toLowerCase()] = String(v ?? "").trim();
    }
    const text = norm["soal"] || norm["pertanyaan"] || norm["question_text"] || "";
    if (!text) return;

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
      weight: safeWeight,
      order_index: out.length + 1,
    });
  });

  return out;
}

export async function parseDocxQuestions(
  file: File,
  uploadImage: (blob: Blob, filename: string) => Promise<string>,
  defaultWeight = 1
): Promise<ImportedQuestionInput[]> {
  const safeWeight = Math.max(0.1, Number(defaultWeight) || 1);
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

  // 1. Inspect standard Word tables first: No | Jenis | Isi | Jawaban
  const tables = Array.from(xmlDoc.getElementsByTagName("w:tbl"));
  if (tables.length > 0) {
    const collectedTableRows: TableRowInput[] = [];
    for (const tbl of tables) {
      const trs = Array.from(tbl.getElementsByTagName("w:tr"));
      let jenisCol = 1;
      let isiCol = 2;
      let jawabanCol = 3;
      let started = false;

      for (const tr of trs) {
        const tcs = Array.from(tr.getElementsByTagName("w:tc"));
        const cellVals: { text: string; imageUrl: string }[] = [];
        for (const tc of tcs) {
          const ps = Array.from(tc.getElementsByTagName("w:p"));
          const textLines: string[] = [];
          let firstImageUrl = "";
          for (const p of ps) {
            const pText = Array.from(p.getElementsByTagName("w:t"))
              .map((n) => n.textContent ?? "")
              .join("")
              .trim();
            if (pText) textLines.push(pText);
            if (!firstImageUrl) {
              const blips = Array.from(p.getElementsByTagName("a:blip"));
              for (const blip of blips) {
                const rId = blip.getAttribute("r:embed");
                if (rId) {
                  const url = await resolveImageUrl(rId);
                  if (url) {
                    firstImageUrl = url;
                    break;
                  }
                }
              }
            }
          }
          cellVals.push({ text: textLines.join("\n").trim(), imageUrl: firstImageUrl });
        }

        const lowerCells = cellVals.map((c) => c.text.toLowerCase());
        const jHeader = lowerCells.findIndex((c) => c === "jenis");
        const iHeader = lowerCells.findIndex((c) => c === "isi" || c === "teks" || c === "konten");
        if (jHeader !== -1 && iHeader !== -1) {
          jenisCol = jHeader;
          isiCol = iHeader;
          const aHeader = lowerCells.findIndex((c) => c === "jawaban" || c === "kunci");
          jawabanCol = aHeader !== -1 ? aHeader : iHeader + 1;
          started = true;
          continue;
        }

        const rowJenisIdx = cellVals.findIndex((c) =>
          ["SOAL", "PERTANYAAN", "JAWABAN", "OPSI", "PILIHAN", "URAIAN", "ESSAY", "ESSAY_NO_INPUT", "ISIAN", "ISIAN SINGKAT"].includes(
            c.text.toUpperCase()
          )
        );
        if (!started && rowJenisIdx === -1) continue;
        started = true;

        if (cellVals.length >= 4) {
          collectedTableRows.push({
            jenis: cellVals[jenisCol]?.text ?? "",
            isi: cellVals[isiCol]?.text ?? "",
            imageUrl: cellVals[isiCol]?.imageUrl ?? "",
            jawaban: cellVals[jawabanCol]?.text ?? "",
          });
        } else if (cellVals.length === 3 && rowJenisIdx !== -1) {
          // Horizontally merged / omitted No column
          collectedTableRows.push({
            jenis: cellVals[rowJenisIdx]?.text ?? "",
            isi: cellVals[rowJenisIdx + 1]?.text ?? "",
            imageUrl: cellVals[rowJenisIdx + 1]?.imageUrl ?? "",
            jawaban: cellVals[rowJenisIdx + 2]?.text ?? "",
          });
        }
      }
    }

    const fromTables = parseTableQuestionBlocks(collectedTableRows, safeWeight);
    if (fromTables.length > 0) {
      return fromTables;
    }
  }

  // 2. Fallback to legacy numbered-paragraph format (1., A.-E., KUNCI:, TIPE:)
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
        weight: safeWeight,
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

function buildTableQuestionRowsAoa(items: Question[]): {
  aoa: (string | number)[][];
  merges: XLSX.Range[];
} {
  const aoa: (string | number)[][] = [
    ["Form Import Soal Pilihan Ganda berdasarkan Topik yang dipilih"],
    ["Jawaban diisi dengan angka 1 untuk jawaban benar, 0 untuk jawaban salah"],
    ["Cell yang berwarna kuning tidak perlu diisi"],
    ["No", "Jenis", "Isi", "Jawaban"],
  ];
  const merges: XLSX.Range[] = [];
  const letters = ["A", "B", "C", "D", "E"] as const;

  items.forEach((q, idx) => {
    const startRow = aoa.length;
    const isChoice = q.question_type === "single_choice" || q.question_type === "multiple_choice";

    if (isChoice) {
      const correctSet = new Set(
        q.correct_option
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      );
      aoa.push([idx + 1, "SOAL", q.question_text, ""]);
      const optList = letters
        .map((letter) => ({
          letter,
          text: String(q[`option_${letter.toLowerCase()}` as keyof Question] ?? ""),
        }))
        .filter((o) => o.text.trim() !== "");

      optList.forEach((opt) => {
        aoa.push(["", "JAWABAN", opt.text, correctSet.has(opt.letter) ? 1 : 0]);
      });

      const endRow = aoa.length - 1;
      if (endRow > startRow) {
        merges.push({ s: { r: startRow, c: 0 }, e: { r: endRow, c: 0 } });
      }
    } else {
      const jenisLabel =
        q.question_type === "short_answer"
          ? "ISIAN"
          : q.question_type === "essay_no_input"
            ? "ESSAY_NO_INPUT"
            : "URAIAN";
      aoa.push([idx + 1, jenisLabel, q.question_text, q.correct_option || ""]);
    }
  });

  return { aoa, merges };
}

function buildQuestionTemplateSheets(): {
  templateSheet: XLSX.WorkSheet;
  guideSheet: XLSX.WorkSheet;
} {
  const sampleItems: Question[] = [
    {
      id: "sample-1",
      exam_id: "sample",
      question_type: "single_choice",
      question_text:
        "Nadia menjadi juri penentu lomba desain web sekolah. Karya tim sahabatnya belum selesai dan banyak celah teknis, sedangkan karya tim dari kelas lain jauh lebih rapi. Berdasarkan prinsip Q.S. Al-Maidah: 8, langkah paling tepat yang harus diambil Nadia adalah...",
      question_image_url: "",
      option_a:
        "Memberi nilai yang seimbang kepada kedua tim agar konflik persahabatan tidak melebar ke luar lomba.",
      option_b:
        "Meminta panitia memperpanjang tenggat waktu revisi khusus bagi kedua tim finalis agar hasilnya setara.",
      option_c:
        "Mengundurkan diri dari kursi juri secara mendadak agar keputusan pemenang diserahkan kepada pembina.",
      option_d:
        "Menilai karya sesuai rubrik teknis lalu menyampaikan catatan evaluasi secara santun kepada sahabatnya.",
      option_e:
        "Menambahkan poin kreativitas untuk tim sahabatnya selama selisih nilai akhir tidak melampaui juara satu.",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "D",
      weight: 1,
      order_index: 1,
      created_at: "",
    },
    {
      id: "sample-2",
      exam_id: "sample",
      question_type: "multiple_choice",
      question_text:
        "Contoh PG Kompleks (boleh pilih lebih dari satu jawaban benar dengan angka 1): Manakah pasangan pernyataan dan hukum bacaan / rumus yang benar? (Misal $2x + 5 = 15$ menghasilkan $x = 5$)",
      question_image_url: "",
      option_a: "Nilai $x = 5$ memenuhi persamaan $2x + 5 = 15$",
      option_b: "Semua bilangan genap merupakan bilangan ganjil",
      option_c: "Lafal الْحَقَّ termasuk hukum bacaan Alif Lam Qamariyah",
      option_d: "Rumus luas persegi dengan sisi $s$ adalah $4s$",
      option_e: "Ibadah salat wajib memiliki batas waktu yang pasti",
      option_a_image_url: "",
      option_b_image_url: "",
      option_c_image_url: "",
      option_d_image_url: "",
      option_e_image_url: "",
      correct_option: "A, C, E",
      weight: 1,
      order_index: 2,
      created_at: "",
    },
  ];

  const { aoa, merges } = buildTableQuestionRowsAoa(sampleItems);
  const templateSheet = XLSX.utils.aoa_to_sheet(aoa);
  templateSheet["!merges"] = merges;
  templateSheet["!cols"] = [
    { wch: 8 },
    { wch: 14 },
    { wch: 86 },
    { wch: 12 },
  ];

  const guideRows = [
    {
      Kolom: "No",
      Aturan: "Nomor urut soal (boleh di-merge vertikal seperti contoh)",
      Keterangan: "Penanda blok tetap mengikuti kata SOAL pada kolom Jenis.",
    },
    {
      Kolom: "Jenis",
      Aturan: "SOAL / JAWABAN (atau ISIAN / URAIAN / ESSAY_NO_INPUT)",
      Keterangan:
        "Baris SOAL berisi teks pertanyaan. Baris-baris JAWABAN tepat di bawahnya menjadi opsi A sampai E.",
    },
    {
      Kolom: "Isi",
      Aturan: "Teks soal atau teks opsi jawaban",
      Keterangan:
        "Mendukung teks Arab RTL, Aksara Jawa, dan rumus matematika/kimia KaTeX ($...$ atau $$...$$).",
    },
    {
      Kolom: "Jawaban",
      Aturan: "1 = Benar, 0 = Salah (kosongkan pada baris SOAL)",
      Keterangan:
        "Untuk Pilihan Ganda tunggal isi satu baris JAWABAN dengan angka 1. Untuk PG Kompleks, isi angka 1 pada lebih dari satu opsi.",
    },
    {
      Kolom: "Bobot Soal",
      Aturan: "Diatur terpusat di Pengaturan Ujian",
      Keterangan:
        "Tidak perlu mengisi bobot pada setiap baris soal karena bobot otomatis mengikuti Pengaturan Ujian.",
    },
  ];
  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet["!cols"] = [{ wch: 14 }, { wch: 46 }, { wch: 68 }];

  return { templateSheet, guideSheet };
}

export function downloadQuestionTemplateExcel(): void {
  const { templateSheet, guideSheet } = buildQuestionTemplateSheets();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, templateSheet, "Template Soal");
  XLSX.utils.book_append_sheet(wb, guideSheet, "Panduan Pengisian");
  XLSX.writeFile(wb, "template-soal-moes-cbt.xlsx");
}

export function exportQuestionsToExcel(examTitle: string, questions: Question[]): void {
  const { aoa, merges } = buildTableQuestionRowsAoa(questions);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  if (merges.length > 0) ws["!merges"] = merges;
  ws["!cols"] = [{ wch: 8 }, { wch: 14 }, { wch: 86 }, { wch: 12 }];

  const { templateSheet, guideSheet } = buildQuestionTemplateSheets();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Bank Soal");
  XLSX.utils.book_append_sheet(wb, templateSheet, "Template Soal");
  XLSX.utils.book_append_sheet(wb, guideSheet, "Panduan Pengisian");

  const slug = examTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ujian";
  XLSX.writeFile(wb, `soal-${slug}.xlsx`);
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function downloadQuestionTemplateDocx(): Promise<void> {
  const sampleBlocks = [
    {
      no: 1,
      soal: "Nadia menjadi juri penentu lomba desain web sekolah. Karya tim sahabatnya belum selesai dan banyak celah teknis, sedangkan karya tim dari kelas lain jauh lebih rapi. Berdasarkan prinsip Q.S. Al-Maidah: 8, langkah paling tepat yang harus diambil Nadia adalah...",
      options: [
        { isi: "Memberi nilai yang seimbang kepada kedua tim agar konflik persahabatan tidak melebar ke luar lomba.", jawaban: "0" },
        { isi: "Meminta panitia memperpanjang tenggat waktu revisi khusus bagi kedua tim finalis agar hasilnya setara.", jawaban: "0" },
        { isi: "Mengundurkan diri dari kursi juri secara mendadak agar keputusan pemenang diserahkan kepada pembina.", jawaban: "0" },
        { isi: "Menilai karya sesuai rubrik teknis lalu menyampaikan catatan evaluasi secara santun kepada sahabatnya.", jawaban: "1" },
        { isi: "Menambahkan poin kreativitas untuk tim sahabatnya selama selisih nilai akhir tidak melampaui juara satu.", jawaban: "0" },
      ],
    },
    {
      no: 2,
      soal: "Contoh PG Kompleks (isi angka 1 pada semua jawaban yang benar): Nilai $x$ manakah yang merupakan bilangan prima kurang dari 8?",
      options: [
        { isi: "2", jawaban: "1" },
        { isi: "4", jawaban: "0" },
        { isi: "5", jawaban: "1" },
        { isi: "6", jawaban: "0" },
        { isi: "7", jawaban: "1" },
      ],
    },
  ];

  const makeCell = (text: string, opts?: { vMerge?: "restart" | "continue"; fill?: string; bold?: boolean; align?: "center" | "left"; width?: number }) => {
    const shd = opts?.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : "";
    const vm = opts?.vMerge === "restart" ? '<w:vMerge w:val="restart"/>' : opts?.vMerge === "continue" ? "<w:vMerge/>" : "";
    const tcW = opts?.width ? `<w:tcW w:w="${opts.width}" w:type="dxa"/>` : "";
    const jc = opts?.align === "center" ? '<w:jc w:val="center"/>' : "";
    const bTag = opts?.bold ? "<w:b/>" : "";
    return `<w:tc><w:tcPr>${tcW}${vm}${shd}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr>${jc}</w:pPr><w:r><w:rPr>${bTag}</w:rPr><w:t xml:space="preserve">${escapeXmlText(text)}</w:t></w:r></w:p></w:tc>`;
  };

  const headerRowXml =
    `<w:tr>${makeCell("No", { fill: "E8EEF5", bold: true, align: "center", width: 800 })}` +
    `${makeCell("Jenis", { fill: "E8EEF5", bold: true, align: "center", width: 1500 })}` +
    `${makeCell("Isi", { fill: "E8EEF5", bold: true, width: 6400 })}` +
    `${makeCell("Jawaban", { fill: "E8EEF5", bold: true, align: "center", width: 1300 })}</w:tr>`;

  const bodyRowsXml = sampleBlocks
    .map((b) => {
      const soalRow =
        `<w:tr>${makeCell(String(b.no), { vMerge: "restart", align: "center", bold: true, width: 800 })}` +
        `${makeCell("SOAL", { bold: true, align: "center", width: 1500 })}` +
        `${makeCell(b.soal, { width: 6400 })}` +
        `${makeCell("", { fill: "FFF2CC", align: "center", width: 1300 })}</w:tr>`;
      const optRows = b.options
        .map(
          (o) =>
            `<w:tr>${makeCell("", { vMerge: "continue", align: "center", width: 800 })}` +
            `${makeCell("JAWABAN", { align: "center", width: 1500 })}` +
            `${makeCell(o.isi, { width: 6400 })}` +
            `${makeCell(o.jawaban, { align: "center", width: 1300 })}</w:tr>`
        )
        .join("");
      return soalRow + optRows;
    })
    .join("");

  const tblXml =
    `<w:tbl><w:tblPr><w:tblW w:w="10000" w:type="dxa"/><w:tblBorders>` +
    `<w:top w:val="single" w:sz="6" w:space="0" w:color="94A3B8"/>` +
    `<w:left w:val="single" w:sz="6" w:space="0" w:color="94A3B8"/>` +
    `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="94A3B8"/>` +
    `<w:right w:val="single" w:sz="6" w:space="0" w:color="94A3B8"/>` +
    `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
    `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
    `</w:tblBorders></w:tblPr>${headerRowXml}${bodyRowsXml}</w:tbl>`;

  const introParagraphs = [
    "Form Import Soal Pilihan Ganda berdasarkan Topik yang dipilih",
    "Jawaban diisi dengan angka 1 untuk jawaban benar, 0 untuk jawaban salah",
    "Cell yang berwarna kuning tidak perlu diisi (Bobot soal diatur di Pengaturan Ujian)",
  ]
    .map((line) => `<w:p><w:r><w:t xml:space="preserve">${escapeXmlText(line)}</w:t></w:r></w:p>`)
    .join("");

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${introParagraphs}${tblXml}<w:p/><w:sectPr/></w:body></w:document>`;

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    "</Types>";

  const relsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    "</Relationships>";

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", relsXml);
  zip.file("word/document.xml", documentXml);

  const blob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "template-soal-moes-cbt.docx";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

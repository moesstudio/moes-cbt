import { useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import katex from "katex";
import "katex/contrib/mhchem";
import { Clock, Flag, Maximize2, UploadCloud } from "lucide-react";
import { SegmentedControl } from "./SegmentedControl";
import { Button } from "./Button";

/* 1. CountdownTimer */
export interface CountdownTimerProps {
  secondsRemaining: number;
}

export function CountdownTimer({ secondsRemaining }: CountdownTimerProps) {
  const safeSec = Math.max(0, Math.floor(secondsRemaining));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const formatted = [hrs, mins, secs]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

  const tone =
    safeSec <= 60
      ? "bg-danger-soft text-danger border-danger/25"
      : safeSec <= 300
        ? "bg-warning-soft text-warning border-warning/25"
        : "bg-surface-subtle text-text border-border";

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-pill border text-xs sm:text-sm font-semibold font-mono mac-tabular ${tone}`}
      aria-label={`Sisa waktu ${formatted}`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{formatted}</span>
    </div>
  );
}

/* 2. QuestionNavigatorGrid (macOS Inspector Panel) */
export interface NavigatorItem {
  id: string;
  answered: boolean;
  flagged: boolean;
}

export interface QuestionNavigatorGridProps {
  items: NavigatorItem[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

export function QuestionNavigatorGrid({
  items,
  currentIndex,
  onSelect,
}: QuestionNavigatorGridProps) {
  const answeredCount = items.filter((i) => i.answered).length;
  const flaggedCount = items.filter((i) => i.flagged).length;

  return (
    <section
      aria-label="Navigasi Nomor Soal"
      className="mac-window p-4 space-y-4 w-full lg:w-[288px] shrink-0"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">
          Inspector Soal
        </h2>
        <span className="text-xs font-semibold text-text mac-tabular">
          {answeredCount}/{items.length} Terjawab
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {items.map((item, idx) => {
          const isCurrent = idx === currentIndex;
          let style = "bg-surface-subtle text-text-muted hover:text-text";
          let statusText = "Belum dijawab";

          if (item.flagged) {
            style = "bg-warning-soft text-warning border border-warning/40";
            statusText = "Ditandai ragu-ragu";
          } else if (item.answered) {
            style = "bg-success text-on-status";
            statusText = "Sudah dijawab";
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(idx)}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`Soal ${idx + 1}, ${statusText}`}
              className={`relative h-9 rounded-sm text-xs font-semibold mac-tabular transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${style} ${
                isCurrent ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""
              }`}
            >
              {idx + 1}
              {item.flagged && (
                <Flag
                  className="w-2.5 h-2.5 absolute top-1 right-1"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="pt-3 border-t border-border grid grid-cols-2 gap-2 text-[11px] text-text-muted">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-success shrink-0" />
          <span>Dijawab ({answeredCount})</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-warning-soft border border-warning/40 shrink-0" />
          <span>Ragu ({flaggedCount})</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-surface-subtle border border-border shrink-0" />
          <span>Kosong</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm ring-2 ring-accent shrink-0" />
          <span>Aktif</span>
        </div>
      </div>
    </section>
  );
}

/* 3. RichContentRenderer (KaTeX + Arabic RTL + Aksara Jawa + DOMPurify) */
export interface RichContentRendererProps {
  content: string;
  className?: string;
}

function renderRichHtml(raw: string): string {
  if (!raw) return "";
  const hasHtml = /<\/?[a-z][\s\S]*>/i.test(raw);
  const withBreaks = hasHtml ? raw : raw.replace(/\n/g, "<br />");

  const withDisplayMath = withBreaks.replace(
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g,
    (_, a: string | undefined, b: string | undefined) => {
      const expr = (a ?? b ?? "").trim();
      try {
        return katex.renderToString(expr, {
          displayMode: true,
          throwOnError: false,
          strict: false,
        });
      } catch {
        return `$$${expr}$$`;
      }
    }
  );

  const withInlineMath = withDisplayMath.replace(
    /\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g,
    (_, a: string | undefined, b: string | undefined) => {
      const expr = (a ?? b ?? "").trim();
      try {
        return katex.renderToString(expr, {
          displayMode: false,
          throwOnError: false,
          strict: false,
        });
      } catch {
        return `$${expr}$`;
      }
    }
  );

  return DOMPurify.sanitize(withInlineMath, {
    ADD_ATTR: ["dir", "aria-hidden"],
  });
}

export function RichContentRenderer({
  content,
  className = "",
}: RichContentRendererProps) {
  const safeHtml = useMemo(() => renderRichHtml(content), [content]);

  return (
    <div
      dir="auto"
      className={`text-base leading-relaxed text-text break-words max-w-full overflow-x-auto [&_img]:max-h-72 [&_img]:rounded-md [&_img]:border [&_img]:border-border [&_img]:my-2 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1 ${className}`}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}

/* 4. FormulaToolbar */
export interface FormulaToolbarProps {
  onInsert: (snippet: string) => void;
}

type FormulaTab = "math" | "physics" | "chemistry";

const FORMULA_SNIPPETS: Record<FormulaTab, { label: string; snippet: string }[]> = {
  math: [
    { label: "Pecahan", snippet: "$\\frac{a}{b}$" },
    { label: "Akar", snippet: "$\\sqrt{x}$" },
    { label: "Pangkat", snippet: "$x^{2}$" },
    { label: "Integral", snippet: "$\\int_{a}^{b} f(x)\\,dx$" },
    { label: "Sigma", snippet: "$\\sum_{i=1}^{n} x_i$" },
    { label: "Limit", snippet: "$\\lim_{x \\to 0} f(x)$" },
  ],
  physics: [
    { label: "Gaya (F=ma)", snippet: "$F = m \\cdot a$" },
    { label: "Energi Kinetik", snippet: "$E_k = \\frac{1}{2}mv^2$" },
    { label: "Gravitasi", snippet: "$F = G\\frac{m_1 m_2}{r^2}$" },
    { label: "Vektor", snippet: "$\\vec{v} = \\vec{v}_0 + \\vec{a}t$" },
    { label: "Hambatan", snippet: "$R = \\frac{V}{I}$" },
  ],
  chemistry: [
    { label: "Air (H₂O)", snippet: "$\\mathrm{H_2O}$" },
    { label: "Reaksi Panah", snippet: "$\\mathrm{2H_2 + O_2 \\rightarrow 2H_2O}$" },
    { label: "Kesetimbangan", snippet: "$\\mathrm{N_2 + 3H_2 \\rightleftharpoons 2NH_3}$" },
    { label: "Ion Sulfat", snippet: "$\\mathrm{SO_4^{2-}}$" },
    { label: "pH Larutan", snippet: "$\\mathrm{pH} = -\\log[\\mathrm{H^+}]$" },
  ],
};

export function FormulaToolbar({ onInsert }: FormulaToolbarProps) {
  const [tab, setTab] = useState<FormulaTab>("math");

  return (
    <div className="p-3 bg-surface-subtle/70 border border-border rounded-md space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-muted">
          Sisipkan Rumus Cepat (KaTeX)
        </span>
        <SegmentedControl<FormulaTab>
          size="sm"
          ariaLabel="Kategori rumus"
          value={tab}
          onChange={setTab}
          items={[
            { value: "math", label: "Matematika" },
            { value: "physics", label: "Fisika" },
            { value: "chemistry", label: "Kimia" },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FORMULA_SNIPPETS[tab].map((item) => (
          <button
            key={item.label}
            type="button"
            title={`Sisipkan ${item.snippet}`}
            onClick={() => onInsert(item.snippet)}
            className="px-2.5 py-1 rounded-sm bg-surface border border-border text-xs font-medium text-text hover:bg-accent-soft hover:text-accent hover:border-accent/40 transition cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* 5. FileDropzone */
export interface FileDropzoneProps {
  label: string;
  accept: string;
  helperText?: string;
  onFileSelected: (file: File) => void;
  error?: string;
}

export function FileDropzone({
  label,
  accept,
  helperText,
  onFileSelected,
  error,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (files && files[0]) onFileSelected(files[0]);
  };

  return (
    <div className="space-y-1.5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`p-6 rounded-lg border-2 border-dashed text-center transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          error
            ? "border-danger bg-danger-soft"
            : dragging
              ? "border-accent bg-accent-soft"
              : "border-border-input bg-surface-subtle/50 hover:bg-surface-subtle"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <UploadCloud
          className="w-7 h-7 mx-auto text-accent mb-2"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-text">{label}</p>
        {helperText && (
          <p className="text-xs text-text-muted mt-1">{helperText}</p>
        )}
      </div>
      {error && <p className="text-xs text-danger font-medium">{error}</p>}
    </div>
  );
}

/* 6. FullscreenGateOverlay */
export interface FullscreenGateOverlayProps {
  open: boolean;
  title?: string;
  description?: string;
  actionLabel?: string;
  onActivate: () => void;
}

export function FullscreenGateOverlay({
  open,
  title = "Mode Layar Penuh Wajib Aktif",
  description = "Untuk menjaga integritas ujian, aktifkan mode Fullscreen sebelum melanjutkan pengerjaan soal.",
  actionLabel = "Aktifkan Fullscreen & Lanjutkan",
  onActivate,
}: FullscreenGateOverlayProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-bg/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="mac-sheet max-w-md w-full p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-lg bg-accent-soft text-accent mx-auto flex items-center justify-center">
          <Maximize2 className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-text">{title}</h2>
        <p className="text-sm text-text-muted leading-relaxed">{description}</p>
        <Button onClick={onActivate} className="w-full" size="lg">
          {actionLabel}
        </Button>
      </div>
    </div>
  );
}

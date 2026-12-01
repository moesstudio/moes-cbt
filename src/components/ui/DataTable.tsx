import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

export interface Column<T> {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  compact?: boolean;
  page?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  totalCount?: number;
  onPageChange?: (nextPage: number) => void;
  onPageSizeChange?: (nextPageSize: number) => void;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  emptyTitle = "Belum ada data",
  emptyDescription = "Data akan muncul di sini setelah ditambahkan.",
  compact = false,
  page = 1,
  pageSize = 25,
  pageSizeOptions = [10, 20, 50, 100],
  totalCount,
  onPageChange,
  onPageSizeChange,
}: DataTableProps<T>) {
  const total = totalCount ?? data.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(total, page * pageSize);
  const cellPad = compact ? "px-3.5 py-2.5" : "px-4 py-3";

  return (
    <div className="mac-window overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-subtle/70 border-b border-border">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`${cellPad} text-xs font-semibold text-text-muted uppercase tracking-wider ${
                    col.align === "right"
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left"
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  {columns.map((col) => (
                    <td key={col.key} className={cellPad}>
                      <div className="h-4 bg-surface-subtle rounded-sm animate-pulse w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-12 text-center">
                  <p className="font-semibold text-text text-sm">{emptyTitle}</p>
                  <p className="text-xs text-text-muted mt-1">{emptyDescription}</p>
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="hover:bg-surface-subtle/40 transition-colors"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`${cellPad} text-text ${
                        col.align === "right"
                          ? "text-right"
                          : col.align === "center"
                            ? "text-center"
                            : "text-left"
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {onPageChange && (
        <div className="px-4 py-3 border-t border-border bg-surface-subtle/40 flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted">
          <div className="flex flex-wrap items-center gap-3">
            <span className="mac-tabular">
              {total > 0 ? (
                <>
                  Menampilkan{" "}
                  <strong className="text-text">
                    {startItem}–{endItem}
                  </strong>{" "}
                  dari <strong className="text-text">{total}</strong> data • Hal.{" "}
                  <strong className="text-text">{page}</strong>/{totalPages}
                </>
              ) : (
                "0 data ditemukan"
              )}
            </span>
            {onPageSizeChange && (
              <label className="inline-flex items-center gap-1.5">
                <span>Tampilkan:</span>
                <select
                  aria-label="Jumlah data per halaman"
                  value={pageSize}
                  disabled={loading}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                  className="h-7 px-2 rounded-sm bg-surface border border-border-input text-xs text-text font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {pageSizeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} / halaman
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => onPageChange(page - 1)}
              aria-label="Halaman sebelumnya"
              icon={<ChevronLeft className="w-3.5 h-3.5" />}
            >
              Sebelumnya
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => onPageChange(page + 1)}
              aria-label="Halaman berikutnya"
            >
              Berikutnya
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

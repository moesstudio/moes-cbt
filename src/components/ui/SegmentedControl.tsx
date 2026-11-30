import React from "react";

export interface SegmentItem<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  items: SegmentItem<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  fullWidth?: boolean;
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  size = "md",
  fullWidth = false,
  ariaLabel = "Pilihan segmen",
}: SegmentedControlProps<T>) {
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onChange(items[(idx + 1) % items.length].value);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onChange(items[(idx - 1 + items.length) % items.length].value);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center p-1 bg-surface-subtle/80 border border-border rounded-pill gap-1 shadow-inner ${
        fullWidth ? "w-full" : ""
      }`}
    >
      {items.map((item, idx) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-pill font-medium transition duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              fullWidth ? "flex-1" : ""
            } ${size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3.5 text-sm"} ${
              active
                ? "mac-liquid-pill text-text font-semibold"
                : "text-text-muted hover:text-text"
            }`}
          >
            {item.icon && <span aria-hidden="true">{item.icon}</span>}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

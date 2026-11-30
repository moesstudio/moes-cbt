import React from "react";

export type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger";

export interface BadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

const badgeStyles: Record<BadgeVariant, { pill: string; dot: string }> = {
  neutral: { pill: "bg-surface-subtle text-text-muted", dot: "bg-text-muted" },
  accent: { pill: "bg-accent-soft text-accent", dot: "bg-accent" },
  success: { pill: "bg-success-soft text-success", dot: "bg-success" },
  warning: { pill: "bg-warning-soft text-warning", dot: "bg-warning" },
  danger: { pill: "bg-danger-soft text-danger", dot: "bg-danger" },
};

export function Badge({
  variant = "neutral",
  dot = false,
  children,
  className = "",
}: BadgeProps) {
  const s = badgeStyles[variant];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-pill text-xs font-semibold tracking-tight ${s.pill} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-pill ${s.dot}`} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}

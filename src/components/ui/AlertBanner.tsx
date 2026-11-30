import React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";

export type AlertVariant = "info" | "success" | "warning" | "danger";

export interface AlertBannerProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const variantMap: Record<
  AlertVariant,
  { box: string; icon: React.ReactNode; role: "status" | "alert" }
> = {
  info: {
    box: "bg-accent-soft text-accent border-accent/20",
    icon: <Info className="w-4 h-4 shrink-0 mt-0.5" />,
    role: "status",
  },
  success: {
    box: "bg-success-soft text-success border-success/20",
    icon: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />,
    role: "status",
  },
  warning: {
    box: "bg-warning-soft text-warning border-warning/20",
    icon: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />,
    role: "alert",
  },
  danger: {
    box: "bg-danger-soft text-danger border-danger/20",
    icon: <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />,
    role: "alert",
  },
};

export function AlertBanner({
  variant = "info",
  title,
  children,
  onDismiss,
  className = "",
}: AlertBannerProps) {
  const cfg = variantMap[variant];

  return (
    <div
      role={cfg.role}
      className={`flex items-start gap-3 p-3.5 rounded-md border text-sm ${cfg.box} ${className}`}
    >
      <span aria-hidden="true">{cfg.icon}</span>
      <div className="flex-1 min-w-0 space-y-0.5">
        {title && <p className="font-semibold text-sm">{title}</p>}
        <div className="text-xs sm:text-sm">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan"
          className="p-1 rounded-sm hover:bg-surface/60 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

import type { SchoolSettings } from "../types/cbt";

declare global {
  interface Window {
    SafeExamBrowser?: unknown;
  }
}

export interface BrowserCheckResult {
  allowed: boolean;
  userAgent: string;
}

export function checkExamBrowser(settings: SchoolSettings | null): BrowserCheckResult {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (!settings?.restrict_exam_browser) {
    return { allowed: true, userAgent: ua };
  }

  if (typeof window !== "undefined" && Boolean(window.SafeExamBrowser)) {
    return { allowed: true, userAgent: ua };
  }

  const allowedAgents = (
    settings.allowed_browser_agents || "SafeExamBrowser, SEB, ExamBrowser"
  )
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const normalizedUa = ua.toLowerCase();
  const allowed = allowedAgents.some((agent) => normalizedUa.includes(agent));

  return { allowed, userAgent: ua };
}

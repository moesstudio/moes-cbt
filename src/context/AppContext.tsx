import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SchoolSettings, StaffSession, StudentSession } from "../types/cbt";
import { cbtService, initCbtService } from "../services/cbtService";
import { AlertBanner, type AlertVariant } from "../components/ui";

const STUDENT_SESSION_KEY = "moes_cbt_student_session";
const STUDENT_DEVICE_TOKEN_KEY = "moes_cbt_student_device_token";
const STAFF_SESSION_KEY = "moes_cbt_staff_session";
const THEME_STORAGE_KEY = "moes_cbt_theme";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

interface ToastItem {
  id: string;
  variant: AlertVariant;
  title?: string;
  message: string;
}

interface AppContextValue {
  settings: SchoolSettings | null;
  settingsLoading: boolean;
  refreshSettings: () => Promise<void>;
  studentSession: StudentSession | null;
  setStudentSession: (session: StudentSession | null) => void;
  getDeviceToken: () => string | null;
  staffSession: StaffSession | null;
  setStaffSession: (session: StaffSession | null) => void;
  showToast: (message: string, variant?: AlertVariant, title?: string) => void;
  isDemoMode: boolean;
  runtimeSource: string;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readStoredTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "system";
}

function getSystemDarkPreference(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [runtimeSource, setRuntimeSource] = useState("demo");
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDarkPreference);

  const resolvedTheme: ResolvedTheme =
    theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  const [studentSession, setStudentSessionState] = useState<StudentSession | null>(() => {
    try {
      const raw = localStorage.getItem(STUDENT_SESSION_KEY);
      return raw ? (JSON.parse(raw) as StudentSession) : null;
    } catch {
      return null;
    }
  });

  const [staffSession, setStaffSessionState] = useState<StaffSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(STAFF_SESSION_KEY);
      return raw ? (JSON.parse(raw) as StaffSession) : null;
    } catch {
      return null;
    }
  });

  const showToast = useCallback(
    (message: string, variant: AlertVariant = "info", title?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, variant, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const setStudentSession = useCallback((session: StudentSession | null) => {
    setStudentSessionState(session);
    try {
      if (session) {
        localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(session));
        localStorage.setItem(STUDENT_DEVICE_TOKEN_KEY, session.session_token);
      } else {
        localStorage.removeItem(STUDENT_SESSION_KEY);
        localStorage.removeItem(STUDENT_DEVICE_TOKEN_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const getDeviceToken = useCallback((): string | null => {
    try {
      return localStorage.getItem(STUDENT_DEVICE_TOKEN_KEY);
    } catch {
      return null;
    }
  }, []);

  const setStaffSession = useCallback((session: StaffSession | null) => {
    setStaffSessionState(session);
    try {
      if (session) {
        sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
      } else {
        sessionStorage.removeItem(STAFF_SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const data = await cbtService.getSchoolSettings();
      setSettings(data);
    } catch {
      // ignore transient error
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const info = await initCbtService();
        if (!active) return;
        setIsDemoMode(info.isDemo);
        setRuntimeSource(info.source);

        if (!info.isDemo) {
          const restored = await cbtService.restoreStaffSession();
          if (active && restored) {
            setStaffSession(restored);
          }
        }

        await refreshSettings();
      } finally {
        if (active) setBootstrapping(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshSettings, setStaffSession]);

  return (
    <AppContext.Provider
      value={{
        settings,
        settingsLoading,
        refreshSettings,
        studentSession,
        setStudentSession,
        getDeviceToken,
        staffSession,
        setStaffSession,
        showToast,
        isDemoMode,
        runtimeSource,
        theme,
        resolvedTheme,
        setTheme,
        toggleTheme,
      }}
    >
      {bootstrapping ? (
        <div className="min-h-screen bg-bg flex items-center justify-center p-4">
          <div className="mac-window px-6 py-4 text-sm font-medium text-text-muted">
            Menyiapkan Moes CBT...
          </div>
        </div>
      ) : (
        children
      )}

      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] no-print">
          {toasts.map((t) => (
            <div key={t.id} className="mac-sheet overflow-hidden">
              <AlertBanner
                variant={t.variant}
                title={t.title}
                onDismiss={() =>
                  setToasts((prev) => prev.filter((x) => x.id !== t.id))
                }
              >
                {t.message}
              </AlertBanner>
            </div>
          ))}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

import { Monitor, Moon, Sun } from "lucide-react";
import { useApp, type ThemePreference } from "../../context/AppContext";
import { SegmentedControl } from "./SegmentedControl";

export interface ThemeToggleProps {
  variant?: "icon" | "segmented";
  className?: string;
}

export function ThemeToggle({ variant = "icon", className = "" }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useApp();

  if (variant === "segmented") {
    return (
      <div className={className}>
        <SegmentedControl<ThemePreference>
          size="sm"
          ariaLabel="Mode tampilan aplikasi"
          value={theme}
          onChange={setTheme}
          items={[
            { value: "system", label: "Sistem", icon: <Monitor className="w-3.5 h-3.5" /> },
            { value: "light", label: "Terang", icon: <Sun className="w-3.5 h-3.5" /> },
            { value: "dark", label: "Gelap", icon: <Moon className="w-3.5 h-3.5" /> },
          ]}
        />
      </div>
    );
  }

  const isDark = resolvedTheme === "dark";
  const label = isDark ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={isDark ? "Mode Terang" : "Mode Gelap"}
      aria-pressed={isDark}
      className={`h-8 w-8 rounded-pill inline-flex items-center justify-center mac-liquid-pill text-text hover:text-accent cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}

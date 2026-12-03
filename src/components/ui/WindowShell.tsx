import React, { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  section?: string;
  badge?: string;
}

export interface WindowShellProps {
  title: string;
  subtitle?: string;
  brandName?: string;
  brandSubtitle?: string;
  brandLogoUrl?: string;
  navItems: SidebarNavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  toolbarRight?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
}

export function WindowShell({
  title,
  subtitle,
  brandName = "Moes CBT",
  brandSubtitle = "Portal Sekolah",
  brandLogoUrl = "/moes-cbt-icon.png",
  navItems,
  activeNavId,
  onSelectNav,
  toolbarRight,
  sidebarFooter,
  children,
}: WindowShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const sections = Array.from(
    new Set(navItems.map((item) => item.section ?? "Menu"))
  );

  const renderSidebarBody = () => (
    <div className="flex flex-col h-full">
      <div className="h-[52px] px-4 flex items-center justify-between border-b border-border shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-pill bg-danger/75" />
            <span className="w-2.5 h-2.5 rounded-pill bg-warning/75" />
            <span className="w-2.5 h-2.5 rounded-pill bg-success/75" />
          </div>
          <img
            src={brandLogoUrl}
            alt={`Logo ${brandName}`}
            className="w-7 h-7 rounded-md object-cover border border-border shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-text truncate">{brandName}</p>
            <p className="text-[11px] text-text-muted truncate">{brandSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup navigasi"
          className="lg:hidden p-1.5 rounded-sm text-text-muted hover:text-text hover:bg-surface-subtle cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Menu Utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {sections.map((section) => {
          const items = navItems.filter((i) => (i.section ?? "Menu") === section);
          return (
            <div key={section} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                {section}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = item.id === activeNavId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        onSelectNav(item.id);
                        setMobileOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-sm transition duration-150 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        active
                          ? "mac-liquid-pill text-accent font-semibold"
                          : "text-text hover:bg-surface-subtle/70 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="text-[11px] px-2 py-0.5 rounded-pill bg-surface text-text-muted border border-border mac-tabular">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {sidebarFooter && (
        <div className="p-3 border-t border-border shrink-0">{sidebarFooter}</div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen mac-ambient-bg text-text flex">
      {/* Desktop Frosted Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 mac-vibrancy border-r border-border sticky top-0 h-screen no-print">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden mac-scrim backdrop-blur-xs flex no-print"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-[264px] max-w-[85vw] h-full mac-vibrancy border-r border-border shadow-pop"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Main Content Pane */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="mac-toolbar sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="lg:hidden p-1.5 rounded-sm text-text hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-text truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-text-muted truncate hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {toolbarRight && (
            <div className="flex items-center gap-2 shrink-0">{toolbarRight}</div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

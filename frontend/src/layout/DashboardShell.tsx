import { ReactNode, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  Home,
  Menu,
  Moon,
  Map,
  Sun,
  TrendingUp,
  Clock,
} from "lucide-react";
import { useTheme } from "../hooks/useTheme";

type Props = {
  children?: ReactNode;
  filterRail?: ReactNode;
  workspace?: ReactNode;
  pageTitle?: string;
};

const NAV_LINKS = [
  { label: "Overview", path: "/", icon: Home, disabled: false },
  { label: "Spatial", path: "/spatial", icon: Map, disabled: false },
  { label: "Monitoring", path: "/monitoring", icon: BarChart3, disabled: false },
  { label: "Analytics", path: "/analytics", icon: TrendingUp, disabled: false },
  { label: "Data", path: "/data", icon: Database, disabled: false },
];

export const DashboardShell = ({
  children,
  filterRail,
  workspace,
  pageTitle = "Overview",
}: Props) => {
  const { theme, toggleTheme } = useTheme();
  const [navOpen, setNavOpen] = useState(false);

  const renderedContent =
    children ??
    (filterRail || workspace ? (
      <div className="space-y-6">
        {filterRail && <div>{filterRail}</div>}
        {workspace}
      </div>
    ) : null);

  return (
    <div className="min-h-screen font-sans text-gray-900 dark:text-slate-100">
      <header className="h-14 border-b border-gray-200/70 bg-white/70 backdrop-blur-md px-6 sticky top-0 z-10 dark:bg-slate-900/55 dark:border-slate-800/70">
        <div className="grid h-full w-full grid-cols-3 items-center">
          {/* Left: current page */}
          <div className="min-w-0 justify-self-start flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation menu"
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300/70 bg-white/60 text-gray-700 hover:bg-white/90 dark:border-slate-700/70 dark:text-slate-100 dark:bg-slate-900/40 dark:hover:bg-slate-800/60 transition-colors"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            <h1 className="ui-page-title truncate">{pageTitle}</h1>
          </div>

          {/* Center: brand */}
          <div className="justify-self-center">
          <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-primary-600 to-sky-600 rounded-lg flex items-center justify-center text-white shadow-card">
              <Clock className="w-4.5 h-4.5" />
              </div>
              <div className="leading-none">
                <div className="text-[10px] font-semibold tracking-[0.18em] text-gray-500 dark:text-slate-400">
                  PAKISTAN
                </div>
                <div className="font-display text-[13px] font-extrabold tracking-[0.12em] text-gray-900 dark:text-slate-50">
                  <span className="bg-gradient-to-r from-primary-600 via-sky-500 to-primary-600 bg-clip-text text-transparent">
                    CLIMATE WATCH
                  </span>
                </div>
              </div>
            </div>
        </div>

          {/* Right: actions */}
          <div className="flex items-center gap-3 justify-self-end">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color mode"
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300/70 bg-white/60 text-gray-700 hover:bg-white/90 dark:border-slate-700/70 dark:text-slate-100 dark:bg-slate-900/40 dark:hover:bg-slate-800/60 transition-colors"
          >
              {theme === "dark" ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </button>
          </div>
        </div>
      </header>

      {/* Drawer nav (no fixed sidebar) */}
      {navOpen && (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setNavOpen(false)}
          />
        <aside
            role="dialog"
            aria-modal="true"
            className="absolute left-0 top-0 h-full w-[280px] border-r border-gray-200/70 bg-white/80 p-4 shadow-card backdrop-blur-md dark:border-slate-800/70 dark:bg-slate-900/70"
        >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Navigation
              </span>
            <button
              type="button"
                onClick={() => setNavOpen(false)}
                aria-label="Close navigation menu"
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-200/70 bg-white/60 dark:border-slate-700/70 dark:bg-slate-900/30 hover:bg-white/90 dark:hover:bg-slate-800/60 transition-colors"
            >
                <ChevronLeft className="w-4 h-4 text-gray-600 dark:text-slate-200" />
            </button>
          </div>

            <nav className="mt-4 space-y-1">
            {NAV_LINKS.map(({ label, path, icon: Icon, disabled }) =>
              disabled ? (
                <button
                  key={label}
                  type="button"
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-300 dark:text-slate-600 cursor-not-allowed"
                  disabled
                >
                  <Icon className="w-4 h-4" />
                    <span>{label}</span>
                </button>
              ) : (
                <NavLink
                  key={label}
                  to={path}
                    onClick={() => setNavOpen(false)}
                  className={({ isActive }) =>
                    [
                        "w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                      isActive
                        ? "bg-gray-100 text-gray-900 dark:bg-slate-800 dark:text-white"
                          : "text-gray-700 hover:bg-gray-50 dark:text-slate-200 dark:hover:bg-slate-800/70",
                    ].join(" ")
                  }
                >
                  <Icon className="w-4 h-4" />
                    <span>{label}</span>
                </NavLink>
              ),
            )}
          </nav>
        </aside>
        </div>
      )}

      <main className="p-4 space-y-4 bg-transparent">
          {renderedContent}
        </main>
    </div>
  );
};


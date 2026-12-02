import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  CreditCard,
  Database,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  Receipt,
  TrendingUp,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { isDemoMode } from "../demo/mode";
import { useAuth } from "../lib/auth";
import { SearchBar } from "./SearchBar";
import { ThemeToggle } from "./ThemeToggle";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
};

const navItems: NavItem[] = [
  { to: "/", label: "Resumen", icon: LayoutDashboard },
  { to: "/properties", label: "Propiedades", icon: Building2 },
  { to: "/payments", label: "Pagos", icon: CreditCard },
  { to: "/receipts", label: "Recibos y Conciliación", icon: FileCheck2 },
  { to: "/ipc", label: "Aumentos por IPC", icon: TrendingUp },
  { to: "/expenses", label: "Gastos", icon: Receipt },
  { to: "/settings/ipc", label: "Respaldo e Índices IPC", icon: Database },
  { to: "/users", label: "Usuarios", icon: Users, adminOnly: true },
];

const SIDEBAR_KEY = "sgi-sidebar-open";

function linkClassName({ isActive }: { isActive: boolean }) {
  return [
    "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
    isActive
      ? "bg-white/15 text-white shadow-inner shadow-black/10"
      : "text-[var(--color-sidebar-muted)] hover:bg-white/10 hover:text-white",
  ].join(" ");
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = user?.role === "ADMIN";
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_KEY);
      if (stored === "0") return false;
      if (stored === "1") return true;
    } catch {
      /* ignore */
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [sidebarOpen]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="flex min-h-screen">
      <AnimatePresence initial={false}>
        {sidebarOpen ? (
          <motion.aside
            key="sidebar"
            className="flex w-60 shrink-0 flex-col px-4 py-6"
            style={{
              background: "var(--color-sidebar)",
              color: "var(--color-sidebar-fg)",
            }}
            initial={{ opacity: 0, x: -24, width: 0 }}
            animate={{ opacity: 1, x: 0, width: 240 }}
            exit={{ opacity: 0, x: -24, width: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-6 flex items-start justify-between gap-2 px-2">
              <div>
                <p className="font-serif text-lg font-semibold text-white">SGI</p>
                <p className="text-xs text-[var(--color-sidebar-muted)]">
                  Gestión de propiedades
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1.5 text-[var(--color-sidebar-muted)] transition hover:bg-white/10 hover:text-white"
                aria-label="Ocultar menú"
                title="Ocultar menú"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1">
              {visibleNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={linkClassName}
                >
                  <item.icon
                    className="h-4 w-4 shrink-0 opacity-80 transition group-hover:opacity-100"
                    strokeWidth={1.75}
                  />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <p className="mt-6 truncate px-2 text-xs text-[var(--color-sidebar-muted)]">
              {user?.name ?? user?.username}
            </p>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <motion.header
          className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4"
          style={{
            background: "var(--color-header)",
            borderColor: "var(--color-border)",
          }}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {!sidebarOpen ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="ui-btn-ghost shrink-0 px-2.5"
                aria-label="Mostrar menú"
                title="Mostrar menú"
              >
                <Menu className="h-4 w-4" />
              </button>
            ) : null}
            <SearchBar />
          </div>
          <div className="flex items-center gap-2">
            {isDemoMode() ? (
              <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
                Demo
              </span>
            ) : null}
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              className="ui-btn-ghost"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </motion.header>

        <main className="flex-1 overflow-auto px-6 py-8">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}

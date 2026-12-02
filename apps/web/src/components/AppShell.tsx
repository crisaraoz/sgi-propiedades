import { motion } from "framer-motion";
import {
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Receipt,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { SearchBar } from "./SearchBar";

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
  { to: "/expenses", label: "Gastos", icon: Receipt },
  { to: "/users", label: "Usuarios", icon: Users, adminOnly: true },
];

function linkClassName({ isActive }: { isActive: boolean }) {
  return [
    "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
    isActive
      ? "bg-white/10 text-white shadow-inner shadow-black/10"
      : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
  ].join(" ");
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = user?.role === "ADMIN";

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="flex min-h-screen">
      <motion.aside
        className="flex w-60 shrink-0 flex-col border-r border-white/10 bg-navy-950/40 px-4 py-6 backdrop-blur-sm"
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-8 px-2">
          <p className="font-serif text-lg font-semibold text-white">SGI</p>
          <p className="text-xs text-slate-500">Gestión de propiedades</p>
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
                className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:text-slate-300"
                strokeWidth={1.75}
              />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-6 truncate px-2 text-xs text-slate-500">
          {user?.name ?? user?.username}
        </p>
      </motion.aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <motion.header
          className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-navy-900/30 px-6 py-4 backdrop-blur-sm"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
        >
          <SearchBar />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" />
            Salir
          </button>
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
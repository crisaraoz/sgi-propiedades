import { LogOut } from "lucide-react";
import { useAuth } from "../lib/auth";

export function HomePage() {
  const { user, logout } = useAuth();

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-8">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-white">
            Panel principal
          </h1>
          <p className="mt-2 text-slate-400">
            Bienvenido,{" "}
            <span className="text-slate-200">{user?.name ?? user?.username}</span>
            {user?.role ? (
              <span className="text-slate-500"> · {user.role}</span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
        >
          <LogOut className="h-4 w-4" />
          Salir
        </button>
      </header>
      <p className="mt-8 text-slate-400">
        Módulos del sistema se integrarán en las próximas tareas.
      </p>
    </div>
  );
}
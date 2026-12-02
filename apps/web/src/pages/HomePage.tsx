import { LogOut } from "lucide-react";
import { useAuth } from "../lib/auth";

export function HomePage() {
  const { user, logout } = useAuth();

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-8">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
            Panel principal
          </h1>
          <p className="mt-2 text-[var(--color-muted)]">
            Bienvenido,{" "}
            <span className="text-[var(--color-text)]">{user?.name ?? user?.username}</span>
            {user?.role ? (
              <span className="text-[var(--color-muted)]"> · {user.role}</span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-4 py-2 text-sm text-[var(--color-text)] transition hover:bg-[var(--color-accent-soft)]"
        >
          <LogOut className="h-4 w-4" />
          Salir
        </button>
      </header>
      <p className="mt-8 text-[var(--color-muted)]">
        Módulos del sistema se integrarán en las próximas tareas.
      </p>
    </div>
  );
}
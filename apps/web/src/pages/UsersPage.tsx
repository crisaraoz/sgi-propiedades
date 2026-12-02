import { motion } from "framer-motion";
import { Loader2, Pencil, Plus, Users } from "lucide-react";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { Navigate } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { apiFetch } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToastOn } from "../lib/toast";
import { formatDate } from "../lib/format";

type UserRole = "ADMIN" | "OPERATOR";

type UserRecord = {
  id: string;
  username: string;
  email: string | null;
  role: UserRole;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

const cardMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

const roleLabels: Record<UserRole, string> = {
  ADMIN: "Administrador",
  OPERATOR: "Operador",
};

const emptyCreate = {
  username: "",
  password: "",
  name: "",
  email: "",
  role: "OPERATOR" as UserRole,
};

function apiErrorMessage(res: Response): string {
  if (res.status === 403) return "No tenés permiso para esta acción.";
  if (res.status === 409) return "El nombre de usuario ya existe.";
  if (res.status === 400) return "Datos inválidos. Revisá el formulario.";
  return "No se pudo completar la operación.";
}

export function UsersPage() {
  const { user: authUser, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createOk, setCreateOk] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    username: "",
    name: "",
    email: "",
    role: "OPERATOR" as UserRole,
    active: true,
    password: "",
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [editOk, setEditOk] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useToastOn(createOk, "success");
  useToastOn(editOk, "success");
  useToastOn(createError, "error");
  useToastOn(editError, "error");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await apiFetch("/users");
      if (res.status === 403) {
        setForbidden(true);
        setUsers([]);
        return;
      }
      if (!res.ok) {
        setError("No se pudieron cargar los usuarios");
        setUsers([]);
        return;
      }
      setUsers((await res.json()) as UserRecord[]);
    } catch {
      setError("No se pudieron cargar los usuarios");
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authUser?.role === "ADMIN") void loadUsers();
  }, [authUser?.role, loadUsers]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-16 text-[var(--color-muted)]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (authUser?.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  const startEdit = (u: UserRecord) => {
    setEditingId(u.id);
    setEditForm({
      username: u.username,
      name: u.name,
      email: u.email ?? "",
      role: u.role,
      active: u.active,
      password: "",
    });
    setEditError(null);
    setEditOk(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError(null);
    setEditOk(null);
  };

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateOk(null);
    const res = await apiFetch("/users", {
      method: "POST",
      body: JSON.stringify({
        username: createForm.username.trim(),
        password: createForm.password,
        name: createForm.name.trim(),
        role: createForm.role,
        email: createForm.email.trim() || undefined,
      }),
    });
    if (!res.ok) {
      setCreateError(apiErrorMessage(res));
      return;
    }
    setCreateForm(emptyCreate);
    setCreateOk("Usuario creado");
    setShowCreate(false);
    await loadUsers();
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setSavingEdit(true);
    setEditError(null);
    setEditOk(null);
    const body: Record<string, unknown> = {
      username: editForm.username.trim(),
      name: editForm.name.trim(),
      role: editForm.role,
      active: editForm.active,
      email: editForm.email.trim() || null,
    };
    if (editForm.password.trim()) {
      body.password = editForm.password;
    }
    const res = await apiFetch(`/users/${editingId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    setSavingEdit(false);
    if (!res.ok) {
      setEditError(apiErrorMessage(res));
      return;
    }
    setEditOk("Cambios guardados");
    setEditingId(null);
    await loadUsers();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <motion.header
        className="flex flex-wrap items-end justify-between gap-4"
        {...cardMotion}
        transition={{ duration: 0.4 }}
      >
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
            Usuarios
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Altas y permisos del equipo (solo administradores)
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreate((v) => !v);
            setCreateError(null);
            setCreateOk(null);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          {showCreate ? "Ocultar formulario" : "Nuevo usuario"}
        </button>
      </motion.header>

      {showCreate ? (
        <motion.form
          onSubmit={createUser}
          className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
          {...cardMotion}
          transition={{ duration: 0.35 }}
        >
          <h2 className="flex items-center gap-2 font-medium text-[var(--color-text)]">
            <Users className="h-4 w-4 text-[var(--color-accent)]" />
            Nuevo usuario
          </h2>
          {createError ? (
            <p className="rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">
              {createError}
            </p>
          ) : null}
          {createOk ? (
            <p className="rounded-lg border border-emerald-400/30 bg-emerald-950/20 px-3 py-2 text-sm text-emerald-200">
              {createOk}
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-[var(--color-muted)]">
              Usuario
              <input
                required
                autoComplete="off"
                className={`${inputCls} mt-1 w-full`}
                value={createForm.username}
                onChange={(e) =>
                  setCreateForm({ ...createForm, username: e.target.value })
                }
              />
            </label>
            <label className="block text-sm text-[var(--color-muted)]">
              Contraseña
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                className={`${inputCls} mt-1 w-full`}
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm({ ...createForm, password: e.target.value })
                }
              />
            </label>
            <label className="block text-sm text-[var(--color-muted)]">
              Nombre
              <input
                required
                className={`${inputCls} mt-1 w-full`}
                value={createForm.name}
                onChange={(e) =>
                  setCreateForm({ ...createForm, name: e.target.value })
                }
              />
            </label>
            <label className="block text-sm text-[var(--color-muted)]">
              Email (opcional)
              <input
                type="email"
                className={`${inputCls} mt-1 w-full`}
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm({ ...createForm, email: e.target.value })
                }
              />
            </label>
            <label className="block text-sm text-[var(--color-muted)]">
              Rol
              <select
                className={`${inputCls} mt-1 w-full`}
                value={createForm.role}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    role: e.target.value as UserRole,
                  })
                }
              >
                <option value="OPERATOR">Operador</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </label>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Crear usuario
          </button>
        </motion.form>
      ) : null}

      <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h2 className="font-medium text-[var(--color-text)]">Listado</h2>
        {loading ? (
          <div className="flex justify-center py-12 text-[var(--color-muted)]">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : forbidden ? (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/20 px-3 py-2 text-sm text-amber-100">
            No tenés permiso para ver usuarios (403).
          </p>
        ) : error ? (
          <p className="mt-3 rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Sin usuarios adicionales"
            description="Creá operadores o administradores para que accedan al sistema."
          />
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {users.map((u) => (
              <li key={u.id} className="py-3 text-sm">
                {editingId === u.id ? (
                  <form onSubmit={saveEdit} className="space-y-3">
                    {editError ? (
                      <p className="rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">
                        {editError}
                      </p>
                    ) : null}
                    {editOk ? (
                      <p className="rounded-lg border border-emerald-400/30 bg-emerald-950/20 px-3 py-2 text-sm text-emerald-200">
                        {editOk}
                      </p>
                    ) : null}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm text-[var(--color-muted)]">
                        Usuario
                        <input
                          required
                          className={`${inputCls} mt-1 w-full`}
                          value={editForm.username}
                          onChange={(e) =>
                            setEditForm({ ...editForm, username: e.target.value })
                          }
                        />
                      </label>
                      <label className="block text-sm text-[var(--color-muted)]">
                        Nueva contraseña (opcional)
                        <input
                          type="password"
                          minLength={6}
                          autoComplete="new-password"
                          className={`${inputCls} mt-1 w-full`}
                          value={editForm.password}
                          onChange={(e) =>
                            setEditForm({ ...editForm, password: e.target.value })
                          }
                        />
                      </label>
                      <label className="block text-sm text-[var(--color-muted)]">
                        Nombre
                        <input
                          required
                          className={`${inputCls} mt-1 w-full`}
                          value={editForm.name}
                          onChange={(e) =>
                            setEditForm({ ...editForm, name: e.target.value })
                          }
                        />
                      </label>
                      <label className="block text-sm text-[var(--color-muted)]">
                        Email
                        <input
                          type="email"
                          className={`${inputCls} mt-1 w-full`}
                          value={editForm.email}
                          onChange={(e) =>
                            setEditForm({ ...editForm, email: e.target.value })
                          }
                        />
                      </label>
                      <label className="block text-sm text-[var(--color-muted)]">
                        Rol
                        <select
                          className={`${inputCls} mt-1 w-full`}
                          value={editForm.role}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              role: e.target.value as UserRole,
                            })
                          }
                        >
                          <option value="OPERATOR">Operador</option>
                          <option value="ADMIN">Administrador</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-2 pt-6 text-sm text-[var(--color-muted)]">
                        <input
                          type="checkbox"
                          checked={editForm.active}
                          onChange={(e) =>
                            setEditForm({ ...editForm, active: e.target.checked })
                          }
                          className="rounded border-white/20 bg-[var(--color-input)]"
                        />
                        Activo
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {savingEdit ? "Guardando…" : "Guardar"}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-muted)]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[var(--color-text)]">
                        {u.name}{" "}
                        <span className="text-[var(--color-muted)]">@{u.username}</span>
                        {!u.active ? (
                          <span className="ml-2 text-xs text-amber-300">
                            (inactivo)
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {roleLabels[u.role]}
                        {u.email ? ` · ${u.email}` : ""}
                        {" · Alta "}
                        {formatDate(u.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEdit(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
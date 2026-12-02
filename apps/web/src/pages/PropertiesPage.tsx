import { motion } from "framer-motion";
import { Building2, LayoutGrid, List, Loader2, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import {
  PropertyCreateDrawer,
  type PropertyRecord,
} from "../components/properties/PropertyCreateDrawer";
import { apiFetch } from "../lib/api";
import {
  propertyStatusLabels,
  propertyTypeLabels,
} from "../lib/propertyLabels";

const cardMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

type ViewMode = "cards" | "list";
const VIEW_KEY = "sgi-properties-view";

export function PropertiesPage() {
  const [items, setItems] = useState<PropertyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const stored = localStorage.getItem(VIEW_KEY);
      if (stored === "list" || stored === "cards") return stored;
    } catch {
      /* ignore */
    }
    return "cards";
  });

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, viewMode);
    } catch {
      /* ignore */
    }
  }, [viewMode]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/properties");
      if (!res.ok) {
        setError("No se pudieron cargar las propiedades");
        setItems([]);
        return;
      }
      setItems((await res.json()) as PropertyRecord[]);
    } catch {
      setError("No se pudieron cargar las propiedades");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = items.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q) ||
      p.locality.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <motion.header
        className="flex flex-wrap items-end justify-between gap-4"
        {...cardMotion}
        transition={{ duration: 0.4 }}
      >
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
            Propiedades
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {loading ? "Cargando…" : `${filtered.length} en el listado`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          Nueva propiedad
        </button>
      </motion.header>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Buscar por nombre o dirección…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`${inputCls} min-w-[220px] flex-1`}
        />
        <div
          className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
          role="group"
          aria-label="Modo de vista"
        >
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              viewMode === "cards"
                ? "bg-[var(--color-accent)] text-white"
                : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
            }`}
            aria-pressed={viewMode === "cards"}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              viewMode === "list"
                ? "bg-[var(--color-accent)] text-white"
                : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
            }`}
            aria-pressed={viewMode === "list"}
          >
            <List className="h-3.5 w-3.5" />
            Lista
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-[var(--color-muted)]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : error ? (
        <p className="rounded-xl border border-[color-mix(in_srgb,var(--color-danger)_35%,transparent)] bg-[var(--color-danger-soft)] px-5 py-4 text-[var(--color-danger)]">
          {error}
        </p>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={
            query.trim()
              ? "Sin coincidencias"
              : "Todavía no hay propiedades"
          }
          description={
            query.trim()
              ? "Probá con otro nombre, dirección o localidad."
              : "Registrá el primer inmueble para comenzar a gestionar contratos y pagos."
          }
          action={
            !query.trim() ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                Nueva propiedad
              </button>
            ) : undefined
          }
        />
      ) : viewMode === "cards" ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p, i) => (
            <motion.li
              key={p.id}
              {...cardMotion}
              transition={{ duration: 0.35, delay: 0.03 * i }}
            >
              <Link
                to={`/properties/${p.id}`}
                className="group block h-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-panel transition hover:border-[var(--color-accent)]/40 hover:bg-[var(--color-surface-soft)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <Building2 className="h-5 w-5 text-[var(--color-accent)]" />
                  <span className="rounded-full bg-[var(--color-surface-soft)] px-2 py-0.5 text-xs text-[var(--color-muted)]">
                    {propertyStatusLabels[p.status] ?? p.status}
                  </span>
                </div>
                <h2 className="mt-3 font-medium text-[var(--color-text)] group-hover:text-[var(--color-accent)]">
                  {p.name}
                </h2>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  {propertyTypeLabels[p.type] ?? p.type}
                </p>
                <p className="mt-3 text-sm text-[var(--color-muted)]">
                  {p.address}, {p.locality}
                </p>
              </Link>
            </motion.li>
          ))}
        </ul>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-panel">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">
                  Dirección
                </th>
                <th className="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {filtered.map((p) => (
                <tr
                  key={p.id}
                  className="transition hover:bg-[var(--color-surface-soft)]"
                >
                  <td className="px-4 py-3">
                    <Link
                      to={`/properties/${p.id}`}
                      className="font-medium text-[var(--color-text)] hover:text-[var(--color-accent)]"
                    >
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-[var(--color-muted)]">
                    {propertyTypeLabels[p.type] ?? p.type}
                  </td>
                  <td className="hidden px-4 py-3 text-[var(--color-muted)] sm:table-cell">
                    {p.address}, {p.locality}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-muted)]">
                    {propertyStatusLabels[p.status] ?? p.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PropertyCreateDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={() => void load()}
      />
    </div>
  );
}

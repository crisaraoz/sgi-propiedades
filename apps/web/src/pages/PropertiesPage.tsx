import { motion } from "framer-motion";
import { Building2, Loader2, Plus } from "lucide-react";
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
  "rounded-lg border border-white/10 bg-navy-900/50 px-3 py-2 text-sm text-white outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

export function PropertiesPage() {
  const [items, setItems] = useState<PropertyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState("");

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
          <h1 className="font-serif text-3xl font-semibold text-white">
            Propiedades
          </h1>
          <p className="mt-1 text-sm text-slate-400">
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
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-slate-400">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : error ? (
        <p className="rounded-xl border border-red-400/30 bg-red-950/30 px-5 py-4 text-red-200">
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
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p, i) => (
            <motion.li
              key={p.id}
              {...cardMotion}
              transition={{ duration: 0.35, delay: 0.03 * i }}
            >
              <Link
                to={`/properties/${p.id}`}
                className="group block h-full rounded-xl border border-white/10 bg-[var(--color-surface)] p-5 shadow-lg shadow-black/10 backdrop-blur-sm transition hover:border-[var(--color-accent)]/40 hover:bg-white/[0.02]"
              >
                <div className="flex items-start justify-between gap-2">
                  <Building2 className="h-5 w-5 text-[var(--color-accent)]" />
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400">
                    {propertyStatusLabels[p.status] ?? p.status}
                  </span>
                </div>
                <h2 className="mt-3 font-medium text-white group-hover:text-[var(--color-accent)]">
                  {p.name}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {propertyTypeLabels[p.type] ?? p.type}
                </p>
                <p className="mt-3 text-sm text-slate-400">
                  {p.address}, {p.locality}
                </p>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}

      <PropertyCreateDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={() => void load()}
      />
    </div>
  );
}
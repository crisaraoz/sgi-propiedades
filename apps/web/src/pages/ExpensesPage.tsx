import { motion } from "framer-motion";
import { Loader2, Plus, Receipt } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import type { PropertyRecord } from "../components/properties/PropertyCreateDrawer";
import { EmptyState } from "../components/EmptyState";
import { apiFetch } from "../lib/api";
import { useToastOn } from "../lib/toast";
import { formatDate, formatDateInput, formatMoney } from "../lib/format";

type Expense = {
  id: string;
  propertyId: string;
  spentAt: string;
  category: string;
  amount: string;
  notes: string | null;
};

const cardMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

export function ExpensesPage() {
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loadingProps, setLoadingProps] = useState(true);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formPropertyId, setFormPropertyId] = useState("");

  const [expenseForm, setExpenseForm] = useState({
    spentAt: formatDateInput(new Date().toISOString()),
    category: "",
    amount: "",
    notes: "",
  });

  useToastOn(formOk, "success");
  useToastOn(formError, "error");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingProps(true);
      try {
        const res = await apiFetch("/properties");
        if (!res.ok) {
          if (!cancelled) setError("No se pudieron cargar las propiedades");
          return;
        }
        if (!cancelled) {
          setProperties((await res.json()) as PropertyRecord[]);
        }
      } catch {
        if (!cancelled) setError("No se pudieron cargar las propiedades");
      } finally {
        if (!cancelled) setLoadingProps(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoadingExpenses(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (propertyId) params.set("propertyId", propertyId);
      const qs = params.toString();
      const res = await apiFetch(qs ? `/expenses?${qs}` : "/expenses");
      if (!res.ok) {
        setExpenses([]);
        setError("No se pudieron cargar los gastos");
        return;
      }
      setExpenses((await res.json()) as Expense[]);
    } catch {
      setExpenses([]);
      setError("No se pudieron cargar los gastos");
    } finally {
      setLoadingExpenses(false);
    }
  }, [propertyId]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  const propertyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of properties) map.set(p.id, p.name);
    return map;
  }, [properties]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const ex of expenses) {
      if (ex.category.trim()) set.add(ex.category.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b, "es"));
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const c = categoryFilter.trim().toLowerCase();
    if (!c) return expenses;
    return expenses.filter((ex) => ex.category.toLowerCase().includes(c));
  }, [expenses, categoryFilter]);

  useEffect(() => {
    if (propertyId) setFormPropertyId(propertyId);
  }, [propertyId]);

  const createExpense = async (e: FormEvent) => {
    e.preventDefault();
    const targetPropertyId = formPropertyId || propertyId;
    if (!targetPropertyId) {
      setFormError("Seleccioná una propiedad");
      return;
    }
    setFormError(null);
    setFormOk(null);
    const res = await apiFetch("/expenses", {
      method: "POST",
      body: JSON.stringify({
        propertyId: targetPropertyId,
        spentAt: expenseForm.spentAt,
        category: expenseForm.category.trim(),
        amount: Number(expenseForm.amount),
        notes: expenseForm.notes.trim() || undefined,
      }),
    });
    if (!res.ok) {
      setFormError("No se pudo registrar el gasto");
      return;
    }
    setExpenseForm({
      spentAt: formatDateInput(new Date().toISOString()),
      category: "",
      amount: "",
      notes: "",
    });
    setFormOk("Gasto registrado");
    await loadExpenses();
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
            Gastos
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Todos los gastos; filtrá por propiedad o categoría si querés
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Ocultar formulario" : "Registrar gasto"}
        </button>
      </motion.header>

      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-[200px] flex-1 text-sm text-[var(--color-muted)]">
          Propiedad
          <select
            className={`${inputCls} mt-1 w-full`}
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            disabled={loadingProps}
          >
            <option value="">Todas las propiedades</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-[160px] flex-1 text-sm text-[var(--color-muted)]">
          Categoría
          <input
            list="expense-categories"
            placeholder="Filtrar o escribir…"
            className={`${inputCls} mt-1 w-full`}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
          <datalist id="expense-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
      </div>

      {showForm ? (
        <motion.form
          onSubmit={createExpense}
          className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
          {...cardMotion}
          transition={{ duration: 0.35 }}
        >
          <h2 className="flex items-center gap-2 font-medium text-[var(--color-text)]">
            <Receipt className="h-4 w-4 text-[var(--color-accent)]" />
            Nuevo gasto
          </h2>
          <label className="block text-sm text-[var(--color-muted)]">
            Propiedad
            <select
              required
              className={`${inputCls} mt-1 w-full`}
              value={formPropertyId}
              onChange={(e) => setFormPropertyId(e.target.value)}
            >
              <option value="">Seleccioná una propiedad</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {formError ? (
            <p className="rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">
              {formError}
            </p>
          ) : null}
          {formOk ? (
            <p className="rounded-lg border border-emerald-400/30 bg-emerald-950/20 px-3 py-2 text-sm text-emerald-200">
              {formOk}
            </p>
          ) : null}
          <motion.div className="grid gap-3 sm:grid-cols-2" {...cardMotion}>
            <label className="block text-sm text-[var(--color-muted)]">
              Fecha
              <input
                type="date"
                required
                className={`${inputCls} mt-1 w-full`}
                value={expenseForm.spentAt}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, spentAt: e.target.value })
                }
              />
            </label>
            <label className="block text-sm text-[var(--color-muted)]">
              Categoría
              <input
                required
                list="expense-form-categories"
                className={`${inputCls} mt-1 w-full`}
                value={expenseForm.category}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, category: e.target.value })
                }
              />
              <datalist id="expense-form-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className="block text-sm text-[var(--color-muted)]">
              Monto
              <input
                type="number"
                required
                min={0}
                step="0.01"
                className={`${inputCls} mt-1 w-full`}
                value={expenseForm.amount}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, amount: e.target.value })
                }
              />
            </label>
            <label className="block text-sm text-[var(--color-muted)] sm:col-span-2">
              Notas (opcional)
              <textarea
                rows={2}
                className={`${inputCls} mt-1 w-full resize-none`}
                value={expenseForm.notes}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, notes: e.target.value })
                }
              />
            </label>
          </motion.div>
          <button
            type="submit"
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Guardar gasto
          </button>
        </motion.form>
      ) : null}

      <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h2 className="font-medium text-[var(--color-text)]">
          Listado{" "}
          <span className="text-sm font-normal text-[var(--color-muted)]">
            ({filteredExpenses.length})
          </span>
        </h2>
        {loadingProps || loadingExpenses ? (
          <div className="flex justify-center py-12 text-[var(--color-muted)]">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : error ? (
          <p className="mt-3 rounded-lg border border-[color-mix(in_srgb,var(--color-danger)_35%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        ) : filteredExpenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={
              categoryFilter.trim() || propertyId
                ? "Sin gastos con esos filtros"
                : "Sin gastos registrados"
            }
            description={
              categoryFilter.trim() || propertyId
                ? "Probá otra categoría/propiedad o registrá un nuevo gasto."
                : "Sumá mantenimiento, servicios u otros costos."
            }
          />
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {filteredExpenses.map((ex) => (
              <li
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <p className="text-[var(--color-text)]">
                    {ex.category} · {formatMoney(ex.amount)}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {propertyNameById.get(ex.propertyId) ?? "Propiedad"} ·{" "}
                    {formatDate(ex.spentAt)}
                    {ex.notes ? ` · ${ex.notes}` : ""}
                  </p>
                </div>
                <Link
                  to={`/properties/${ex.propertyId}?tab=gastos`}
                  className="text-xs text-[var(--color-accent)] hover:underline"
                >
                  Ver ficha
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
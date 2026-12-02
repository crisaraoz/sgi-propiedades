import { motion } from "framer-motion";
import { Loader2, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { useToastOn } from "../lib/toast";

type IncreaseRow = {
  leaseId: string;
  propertyId: string;
  propertyName: string;
  tenantName: string;
  frequencyMonths: number;
  nextAdjustmentDate: string;
  currentAmount: string;
  suggestedPercent: number;
  calculatedAmount: string;
  missingPeriods: string[];
};

type IncreasesResponse = {
  endPeriod: string;
  accumulatedSample: number;
  rows: IncreaseRow[];
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

function currentPeriod(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function daysUntil(iso: string): number {
  const target = new Date(iso);
  const now = new Date();
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const b = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((b - a) / 86400000);
}

export function IpcIncreasesPage() {
  const [endPeriod, setEndPeriod] = useState(currentPeriod());
  const [data, setData] = useState<IncreasesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [percents, setPercents] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useToastOn(error, "error");
  useToastOn(okMsg, "success");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/ipc/increases?endPeriod=${encodeURIComponent(endPeriod)}`,
      );
      if (!res.ok) {
        setError("No se pudieron cargar los aumentos");
        return;
      }
      const body = (await res.json()) as IncreasesResponse;
      setData(body);
      const next: Record<string, string> = {};
      for (const row of body.rows) {
        next[row.leaseId] = String(row.suggestedPercent);
      }
      setPercents(next);
    } catch {
      setError("No se pudieron cargar los aumentos");
    } finally {
      setLoading(false);
    }
  }, [endPeriod]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = async (row: IncreaseRow) => {
    setBusyId(row.leaseId);
    setError(null);
    setOkMsg(null);
    try {
      const percent = Number(percents[row.leaseId] ?? row.suggestedPercent);
      const res = await apiFetch(`/ipc/increases/${row.leaseId}/apply`, {
        method: "POST",
        body: JSON.stringify({ percent, endPeriod }),
      });
      if (!res.ok) {
        setError("No se pudo actualizar el valor");
        return;
      }
      setOkMsg(`Valor actualizado en ${row.propertyName}`);
      await load();
    } catch {
      setError("No se pudo actualizar el valor");
    } finally {
      setBusyId(null);
    }
  };

  const calcAmount = (row: IncreaseRow) => {
    const pct = Number(percents[row.leaseId] ?? row.suggestedPercent);
    if (!Number.isFinite(pct)) return row.calculatedAmount;
    const next = Number(row.currentAmount) * (1 + pct / 100);
    return next.toFixed(2);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
          Alquileres por IPC
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Vea el acumulado de IPC del período y actualice los valores
          automáticamente. Los índices se cargan en{" "}
          <Link
            to="/settings/ipc"
            className="text-[var(--color-accent)] underline-offset-2 hover:underline"
          >
            Respaldo e Índices IPC
          </Link>
          .
        </p>
      </motion.header>

      <div className="flex flex-wrap items-end gap-4">
        <label className="block text-sm text-[var(--color-muted)]">
          Mes fin período ajuste
          <input
            type="month"
            className={`${inputCls} mt-1`}
            value={endPeriod}
            onChange={(e) => setEndPeriod(e.target.value)}
          />
        </label>
        <div className="rounded-xl border border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            IPC acumulado del período
          </p>
          <p className="text-2xl font-semibold text-[var(--color-accent)]">
            {data ? `${data.accumulatedSample.toFixed(2)}%` : "—"}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Referencia (hasta 6 meses). Cada contrato usa su propia frecuencia.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--color-shadow)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--color-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando…
          </div>
        ) : !data || data.rows.length === 0 ? (
          <div className="space-y-2 px-4 py-16 text-center text-sm text-[var(--color-muted)]">
            <TrendingUp className="mx-auto h-8 w-8 opacity-40" />
            <p>
              No hay contratos de alquiler con frecuencia y próximo ajuste
              configurados.
            </p>
            <p>
              Completá esos campos al crear/editar el contrato en la ficha de la
              propiedad.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  <th className="px-4 py-3 font-medium">Propiedad</th>
                  <th className="px-4 py-3 font-medium">Frecuencia / próximo</th>
                  <th className="px-4 py-3 font-medium">Valor actual</th>
                  <th className="px-4 py-3 font-medium">% Aumento IPC</th>
                  <th className="px-4 py-3 font-medium">Nuevo valor</th>
                  <th className="px-4 py-3 font-medium">Aplicar</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const days = daysUntil(row.nextAdjustmentDate);
                  return (
                    <tr
                      key={row.leaseId}
                      className="border-b border-[var(--color-border)]/70 last:border-0"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--color-text)]">
                          {row.propertyName}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {row.tenantName}
                        </p>
                        {row.missingPeriods.length > 0 ? (
                          <p className="mt-1 text-xs text-amber-600 dark:text-amber-300">
                            Faltan índices: {row.missingPeriods.join(", ")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[var(--color-text)]">
                          Cada {row.frequencyMonths} meses
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {formatDate(row.nextAdjustmentDate)}
                          {days >= 0
                            ? ` · en ${days} día${days === 1 ? "" : "s"}`
                            : ` · vencido hace ${Math.abs(days)} día${Math.abs(days) === 1 ? "" : "s"}`}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {formatMoney(row.currentAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          step="0.01"
                          className={`${inputCls} w-28`}
                          value={percents[row.leaseId] ?? ""}
                          onChange={(e) =>
                            setPercents((p) => ({
                              ...p,
                              [row.leaseId]: e.target.value,
                            }))
                          }
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-[var(--color-success)]">
                        {formatMoney(calcAmount(row))}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="ui-btn-primary px-3 py-1.5 text-xs"
                          disabled={busyId === row.leaseId}
                          onClick={() => void apply(row)}
                        >
                          {busyId === row.leaseId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : null}
                          Actualizar Valor
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

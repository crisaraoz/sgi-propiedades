import { motion } from "framer-motion";
import { Download, Loader2, Trash2, Upload } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { isDemoMode } from "../demo/mode";
import { resetDemoDb } from "../demo/store";
import { apiFetch } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToastOn } from "../lib/toast";

type IpcRow = {
  id: string;
  period: string;
  variationPercent: string;
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

function currentPeriod(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function IpcSettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const fileRef = useRef<HTMLInputElement>(null);

  const [indices, setIndices] = useState<IpcRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(currentPeriod());
  const [variation, setVariation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useToastOn(error, "error");
  useToastOn(okMsg, "success");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/ipc/indices");
      if (!res.ok) {
        setError("No se pudieron cargar los índices");
        return;
      }
      setIndices((await res.json()) as IpcRow[]);
    } catch {
      setError("No se pudieron cargar los índices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveMonth = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await apiFetch("/ipc/indices", {
        method: "PUT",
        body: JSON.stringify({
          period,
          variationPercent: Number(variation),
        }),
      });
      if (!res.ok) {
        setError("No se pudo guardar el índice");
        return;
      }
      setOkMsg(`Índice ${period} guardado`);
      setVariation("");
      await load();
    } catch {
      setError("No se pudo guardar el índice");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: string) => {
    if (!confirm(`¿Eliminar índice ${p}?`)) return;
    setError(null);
    const res = await apiFetch(`/ipc/indices/${encodeURIComponent(p)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError("No se pudo eliminar");
      return;
    }
    setOkMsg(`Índice ${p} eliminado`);
    await load();
  };

  const downloadBackup = async () => {
    setError(null);
    try {
      const res = await apiFetch("/backup/export");
      if (!res.ok) {
        setError("No se pudo generar el respaldo");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sgi-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setOkMsg("Respaldo descargado");
    } catch {
      setError("No se pudo generar el respaldo");
    }
  };

  const restoreBackup = async (file: File) => {
    if (
      !confirm(
        "Esto reemplazará propiedades, contratos, pagos, gastos, recibos e índices actuales. ¿Continuar?",
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as unknown;
      const res = await apiFetch("/backup/import", {
        method: "POST",
        body: JSON.stringify(json),
      });
      if (res.status === 403) {
        setError("Solo un administrador puede restaurar un respaldo");
        return;
      }
      if (!res.ok) {
        setError("No se pudo restaurar el respaldo");
        return;
      }
      setOkMsg("Respaldo restaurado");
      await load();
    } catch {
      setError("Archivo JSON inválido o error al restaurar");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
          Respaldo e Índices IPC
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Portabilidad de datos e índices mensuales para ajustes de alquiler.
        </p>
      </motion.header>

      <section className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--color-shadow)]">
        <h2 className="font-medium text-[var(--color-text)]">
          Respaldo y portabilidad de datos
        </h2>
        <p className="text-sm text-[var(--color-muted)]">
          Descargá un JSON con propiedades, contratos, pagos, gastos, recibos e
          índices. Podés restaurarlo en otra instalación (solo admin).
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="ui-btn-primary"
            onClick={() => void downloadBackup()}
          >
            <Download className="h-4 w-4" />
            Descargar Respaldo (.json)
          </button>
          {isAdmin ? (
            <>
              <button
                type="button"
                className="ui-btn-ghost"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Restaurar Respaldo (.json)
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void restoreBackup(f);
                }}
              />
            </>
          ) : null}
        </div>
        {isDemoMode() ? (
          <button
            type="button"
            className="text-sm font-medium text-[var(--color-danger)] underline-offset-2 hover:underline"
            onClick={() => {
              if (
                !confirm(
                  "¿Restablecer los datos de demostración originales? Se perderán los cambios locales.",
                )
              ) {
                return;
              }
              resetDemoDb();
              setOkMsg("Datos de demostración restablecidos");
              void load();
            }}
          >
            Restablecer datos de demostración originales
          </button>
        ) : null}
      </section>

      <section className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--color-shadow)]">
        <h2 className="font-medium text-[var(--color-text)]">
          Índices mensuales IPC Argentina (INDEC)
        </h2>
        <p className="text-sm text-[var(--color-muted)]">
          Utilizado para calcular aumentos de alquileres por inflación.
        </p>

        <form
          onSubmit={saveMonth}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="block text-sm text-[var(--color-muted)]">
            Período
            <input
              type="month"
              required
              className={`${inputCls} mt-1`}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </label>
          <label className="block text-sm text-[var(--color-muted)]">
            % IPC
            <input
              required
              type="number"
              step="0.01"
              placeholder="ej: 1.5"
              className={`${inputCls} mt-1 w-32`}
              value={variation}
              onChange={(e) => setVariation(e.target.value)}
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-55"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Guardar Mes
          </button>
        </form>

        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-[var(--color-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando índices…
          </div>
        ) : indices.length === 0 ? (
          <p className="py-4 text-sm text-[var(--color-muted)]">
            Todavía no hay índices. Guardá el primero arriba.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
                <th className="py-2 font-medium">Período (AAAA-MM)</th>
                <th className="py-2 font-medium">Variación mensual (%)</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {indices.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-[var(--color-border)]/60 last:border-0"
                >
                  <td className="py-2.5 font-medium text-[var(--color-text)]">
                    {row.period}
                  </td>
                  <td className="py-2.5 text-[var(--color-text)]">
                    {Number(row.variationPercent).toFixed(2)}%
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      className="inline-flex rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)]"
                      aria-label={`Eliminar ${row.period}`}
                      onClick={() => void remove(row.period)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

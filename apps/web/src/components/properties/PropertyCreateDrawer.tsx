import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiFetch } from "../../lib/api";
import { useToast } from "../../lib/toast";
import {
  propertyStatusLabels,
  propertyTypeLabels,
} from "../../lib/propertyLabels";

export type PropertyRecord = {
  id: string;
  name: string;
  type: string;
  status: string;
  address: string;
  locality: string;
  province: string;
  notes: string | null;
};

const inputCls =
  "w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (property: PropertyRecord) => void;
};

const defaultForm = {
  name: "",
  type: "RENTAL",
  address: "",
  locality: "",
  province: "",
  status: "ACTIVE",
  notes: "",
};

export function PropertyCreateDrawer({ open, onClose, onCreated }: Props) {
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const reset = () => {
    setForm(defaultForm);
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        ...form,
        notes: form.notes.trim() || undefined,
      };
      const res = await apiFetch("/properties", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const msg = "No se pudo crear la propiedad";
        setError(msg);
        toast.error(msg);
        return;
      }
      const created = (await res.json()) as PropertyRecord;
      toast.success("Propiedad creada");
      onCreated(created);
      handleClose();
    } catch {
      const msg = "No se pudo crear la propiedad";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            type="button"
            aria-label="Cerrar"
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
          />
          <motion.aside
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--color-border)] bg-navy-950/95 shadow-2xl backdrop-blur-md"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
          >
            <header className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
              <h2 className="font-serif text-xl font-semibold text-[var(--color-text)]">
                Nueva propiedad
              </h2>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-2 text-[var(--color-muted)] transition hover:bg-[var(--color-accent-soft)] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <form
              onSubmit={onSubmit}
              className="flex flex-1 flex-col overflow-auto px-5 py-5"
            >
              <div className="space-y-4">
                {error ? (
                  <p className="rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">
                    {error}
                  </p>
                ) : null}
                <label className="block text-sm text-[var(--color-muted)]">
                  Nombre
                  <input
                    required
                    className={`${inputCls} mt-1`}
                    value={form.name}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, name: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Tipo
                  <select
                    className={`${inputCls} mt-1`}
                    value={form.type}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, type: e.target.value }))
                    }
                  >
                    {Object.entries(propertyTypeLabels).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Estado
                  <select
                    className={`${inputCls} mt-1`}
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value }))
                    }
                  >
                    {Object.entries(propertyStatusLabels).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Dirección
                  <input
                    required
                    className={`${inputCls} mt-1`}
                    value={form.address}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, address: e.target.value }))
                    }
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm text-[var(--color-muted)]">
                    Localidad
                    <input
                      required
                      className={`${inputCls} mt-1`}
                      value={form.locality}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, locality: e.target.value }))
                      }
                    />
                  </label>
                  <label className="block text-sm text-[var(--color-muted)]">
                    Provincia
                    <input
                      required
                      className={`${inputCls} mt-1`}
                      value={form.province}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, province: e.target.value }))
                      }
                    />
                  </label>
                </div>
                <label className="block text-sm text-[var(--color-muted)]">
                  Notas
                  <textarea
                    rows={3}
                    className={`${inputCls} mt-1 resize-none`}
                    value={form.notes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, notes: e.target.value }))
                    }
                  />
                </label>
              </div>
              <div className="mt-auto flex gap-3 border-t border-[var(--color-border)] pt-5">
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Crear
                </button>
              </div>
            </form>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
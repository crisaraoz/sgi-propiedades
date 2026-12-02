import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Loader2,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DocumentFilePreview } from "../components/properties/DocumentFilePreview";
import { apiFetch } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToastOn } from "../lib/toast";
import { formatDate, formatDateInput, formatMoney } from "../lib/format";
import {
  documentCategoryLabels,
  leaseKindLabels,
  leaseStatusLabels,
  propertyStatusLabels,
  propertyTypeLabels,
} from "../lib/propertyLabels";

const TABS = [
  "datos",
  "contrato",
  "pagos",
  "gastos",
  "documentos",
] as const;
type TabId = (typeof TABS)[number];

const tabLabels: Record<TabId, string> = {
  datos: "Datos",
  contrato: "Contrato",
  pagos: "Pagos",
  gastos: "Gastos",
  documentos: "Documentos",
};

const inputCls =
  "w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

type PropertyDetail = {
  id: string;
  name: string;
  type: string;
  status: string;
  address: string;
  locality: string;
  province: string;
  notes: string | null;
};

type OccupantRow = {
  occupant: {
    id: string;
    fullName: string;
    documentId: string | null;
    phone: string | null;
    email: string | null;
  };
};

type Lease = {
  id: string;
  kind: string;
  startDate: string;
  endDate: string | null;
  monthlyAmount: string;
  paymentDueDay: number;
  status: string;
  notes: string | null;
  occupants: OccupantRow[];
};

type Payment = {
  id: string;
  leaseId: string;
  period: string;
  paidAt: string;
  baseAmount: string;
  penaltyAmount: string;
  method: string | null;
};

type Expense = {
  id: string;
  spentAt: string;
  category: string;
  amount: string;
  notes: string | null;
};

type DocumentRow = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  createdAt: string;
};

function currentMonthPeriod(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function parseTab(value: string | null): TabId {
  if (value && TABS.includes(value as TabId)) return value as TabId;
  return "datos";
}

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));

  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dataForm, setDataForm] = useState<PropertyDetail | null>(null);
  const [savingData, setSavingData] = useState(false);

  const [leases, setLeases] = useState<Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);

  const [leaseForm, setLeaseForm] = useState({
    kind: "RENTAL",
    startDate: formatDateInput(new Date().toISOString()),
    endDate: "",
    monthlyAmount: "",
    paymentDueDay: "10",
    status: "ACTIVE",
    notes: "",
    adjustmentFrequencyMonths: "3",
    nextAdjustmentDate: "",
  });
  const [occupantForm, setOccupantForm] = useState({
    leaseId: "",
    fullName: "",
    documentId: "",
    phone: "",
    email: "",
  });

  const [paymentForm, setPaymentForm] = useState({
    leaseId: "",
    period: currentMonthPeriod(),
    paidAt: formatDateInput(new Date().toISOString()),
    baseAmount: "",
    penaltyAmount: "0",
    method: "",
  });

  const [expenseForm, setExpenseForm] = useState({
    spentAt: formatDateInput(new Date().toISOString()),
    category: "",
    amount: "",
    notes: "",
  });

  const [uploadCategory, setUploadCategory] = useState("OTHER");
  const [uploading, setUploading] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionOk, setActionOk] = useState<string | null>(null);

  useToastOn(actionOk, "success");
  useToastOn(actionError, "error");

  const setTab = (next: TabId) => {
    setSearchParams({ tab: next }, { replace: true });
  };

  const loadProperty = useCallback(async () => {
    if (!id) return;
    const res = await apiFetch(`/properties/${id}`);
    if (!res.ok) throw new Error("notfound");
    const body = (await res.json()) as PropertyDetail;
    setProperty(body);
    setDataForm(body);
  }, [id]);

  const loadTabData = useCallback(async () => {
    if (!id) return;
    const [leasesRes, payRes, expRes, docRes] = await Promise.all([
      apiFetch(`/leases?propertyId=${encodeURIComponent(id)}`),
      apiFetch(`/payments?propertyId=${encodeURIComponent(id)}`),
      apiFetch(`/expenses?propertyId=${encodeURIComponent(id)}`),
      apiFetch(`/documents?propertyId=${encodeURIComponent(id)}`),
    ]);
    if (leasesRes.ok) setLeases((await leasesRes.json()) as Lease[]);
    if (payRes.ok) setPayments((await payRes.json()) as Payment[]);
    if (expRes.ok) setExpenses((await expRes.json()) as Expense[]);
    if (docRes.ok) setDocuments((await docRes.json()) as DocumentRow[]);
  }, [id]);

  const refresh = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      await loadProperty();
      await loadTabData();
    } catch {
      setError("Propiedad no encontrada");
      setProperty(null);
    } finally {
      setLoading(false);
    }
  }, [id, loadProperty, loadTabData]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeLease = useMemo(
    () => leases.find((l) => l.status === "ACTIVE"),
    [leases],
  );

  useEffect(() => {
    const leaseId = activeLease?.id ?? leases[0]?.id ?? "";
    setPaymentForm((f) => (f.leaseId ? f : { ...f, leaseId }));
    setOccupantForm((f) => (f.leaseId ? f : { ...f, leaseId }));
  }, [activeLease, leases]);

  useEffect(() => {
    if (activeLease && !paymentForm.baseAmount) {
      setPaymentForm((f) => ({
        ...f,
        baseAmount: activeLease.monthlyAmount,
      }));
    }
  }, [activeLease, paymentForm.baseAmount]);

  const saveProperty = async (e: FormEvent) => {
    e.preventDefault();
    if (!id || !dataForm) return;
    setSavingData(true);
    setActionError(null);
    setActionOk(null);
    try {
      const res = await apiFetch(`/properties/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...dataForm,
          notes: dataForm.notes?.trim() || undefined,
        }),
      });
      if (!res.ok) {
        setActionError("No se pudieron guardar los datos");
        return;
      }
      const updated = (await res.json()) as PropertyDetail;
      setProperty(updated);
      setDataForm(updated);
      setActionOk("Datos actualizados");
    } catch {
      setActionError("No se pudieron guardar los datos");
    } finally {
      setSavingData(false);
    }
  };

  const deleteProperty = async () => {
    if (!id || !window.confirm("¿Dar de baja esta propiedad?")) return;
    const res = await apiFetch(`/properties/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setActionError("No se pudo eliminar");
      return;
    }
    navigate("/properties", { replace: true });
  };

  const createLease = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setActionError(null);
    setActionOk(null);
    const res = await apiFetch("/leases", {
      method: "POST",
      body: JSON.stringify({
        propertyId: id,
        kind: leaseForm.kind,
        startDate: leaseForm.startDate,
        endDate: leaseForm.endDate || null,
        monthlyAmount: Number(leaseForm.monthlyAmount || 0),
        paymentDueDay: Number(leaseForm.paymentDueDay),
        status: leaseForm.status,
        notes: leaseForm.notes.trim() || undefined,
        adjustmentFrequencyMonths: leaseForm.adjustmentFrequencyMonths
          ? Number(leaseForm.adjustmentFrequencyMonths)
          : null,
        nextAdjustmentDate: leaseForm.nextAdjustmentDate || null,
      }),
    });
    if (res.status === 409) {
      setActionError("Ya hay un contrato activo en esta propiedad");
      return;
    }
    if (!res.ok) {
      setActionError("No se pudo crear el contrato");
      return;
    }
    setActionOk("Contrato creado");
    await loadTabData();
  };

  const addOccupant = async (e: FormEvent) => {
    e.preventDefault();
    if (!occupantForm.leaseId) return;
    setActionError(null);
    const res = await apiFetch(`/leases/${occupantForm.leaseId}/occupants`, {
      method: "POST",
      body: JSON.stringify({
        fullName: occupantForm.fullName,
        documentId: occupantForm.documentId.trim() || undefined,
        phone: occupantForm.phone.trim() || undefined,
        email: occupantForm.email.trim() || undefined,
      }),
    });
    if (!res.ok) {
      setActionError("No se pudo agregar el ocupante");
      return;
    }
    setOccupantForm((f) => ({
      ...f,
      fullName: "",
      documentId: "",
      phone: "",
      email: "",
    }));
    setActionOk("Ocupante agregado");
    await loadTabData();
  };

  const createPayment = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const res = await apiFetch("/payments", {
      method: "POST",
      body: JSON.stringify({
        leaseId: paymentForm.leaseId,
        period: paymentForm.period,
        paidAt: paymentForm.paidAt,
        baseAmount: Number(paymentForm.baseAmount),
        penaltyAmount: Number(paymentForm.penaltyAmount || 0),
        method: paymentForm.method.trim() || undefined,
      }),
    });
    if (res.status === 409) {
      setActionError("Ya existe un pago para ese período");
      return;
    }
    if (!res.ok) {
      setActionError("No se pudo registrar el pago");
      return;
    }
    setActionOk("Pago registrado");
    await loadTabData();
  };

  const createExpense = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setActionError(null);
    const res = await apiFetch("/expenses", {
      method: "POST",
      body: JSON.stringify({
        propertyId: id,
        spentAt: expenseForm.spentAt,
        category: expenseForm.category,
        amount: Number(expenseForm.amount),
        notes: expenseForm.notes.trim() || undefined,
      }),
    });
    if (!res.ok) {
      setActionError("No se pudo registrar el gasto");
      return;
    }
    setExpenseForm({
      spentAt: formatDateInput(new Date().toISOString()),
      category: "",
      amount: "",
      notes: "",
    });
    setActionOk("Gasto registrado");
    await loadTabData();
  };

  const uploadDocument = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!id) return;
    const fileInput = e.currentTarget.elements.namedItem(
      "file",
    ) as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) return;
    setUploading(true);
    setActionError(null);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("propertyId", id);
    fd.append("category", uploadCategory);
    try {
      const res = await apiFetch("/documents", { method: "POST", body: fd });
      if (!res.ok) {
        setActionError("No se pudo subir el archivo");
        return;
      }
      setActionOk("Documento subido");
      e.currentTarget.reset();
      await loadTabData();
    } catch {
      setActionError("No se pudo subir el archivo");
    } finally {
      setUploading(false);
    }
  };

  const removeDocument = async (docId: string) => {
    if (!window.confirm("¿Eliminar este documento?")) return;
    const res = await apiFetch(`/documents/${docId}`, { method: "DELETE" });
    if (!res.ok) {
      setActionError("No se pudo eliminar el documento");
      return;
    }
    await loadTabData();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-[var(--color-muted)]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (error || !property || !dataForm) {
    return (
      <div className="mx-auto max-w-lg space-y-4 text-center">
        <p className="text-red-200">{error ?? "Error"}</p>
        <Link
          to="/properties"
          className="inline-flex items-center gap-2 text-sm text-[var(--color-accent)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al listado
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/properties"
            className="mb-2 inline-flex items-center gap-1 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-muted)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Propiedades
          </Link>
          <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
            {property.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {property.address}, {property.locality} ·{" "}
            {propertyTypeLabels[property.type] ?? property.type}
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => void deleteProperty()}
            className="inline-flex items-center gap-2 rounded-lg border border-red-400/30 px-3 py-2 text-sm text-[var(--color-danger)] transition hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" />
            Dar de baja
          </button>
        ) : null}
      </header>

      <nav className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={[
              "rounded-t-lg px-4 py-2 text-sm font-medium transition",
              tab === t
                ? "bg-[var(--color-accent-soft)] text-white"
                : "text-[var(--color-muted)] hover:text-[var(--color-text)]",
            ].join(" ")}
          >
            {tabLabels[t]}
          </button>
        ))}
      </nav>

      {actionError ? (
        <p className="rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200">
          {actionError}
        </p>
      ) : null}
      {actionOk ? (
        <p className="rounded-lg border border-emerald-400/20 bg-emerald-950/20 px-3 py-2 text-sm text-emerald-200">
          {actionOk}
        </p>
      ) : null}

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25 }}
        >
          {tab === "datos" ? (
            <form
              onSubmit={saveProperty}
              className="max-w-2xl space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
            >
              <label className="block text-sm text-[var(--color-muted)]">
                Nombre
                <input
                  required
                  className={`${inputCls} mt-1`}
                  value={dataForm.name}
                  onChange={(e) =>
                    setDataForm({ ...dataForm, name: e.target.value })
                  }
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm text-[var(--color-muted)]">
                  Tipo
                  <select
                    className={`${inputCls} mt-1`}
                    value={dataForm.type}
                    onChange={(e) =>
                      setDataForm({ ...dataForm, type: e.target.value })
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
                    value={dataForm.status}
                    onChange={(e) =>
                      setDataForm({ ...dataForm, status: e.target.value })
                    }
                  >
                    {Object.entries(propertyStatusLabels).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-sm text-[var(--color-muted)]">
                Dirección
                <input
                  required
                  className={`${inputCls} mt-1`}
                  value={dataForm.address}
                  onChange={(e) =>
                    setDataForm({ ...dataForm, address: e.target.value })
                  }
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm text-[var(--color-muted)]">
                  Localidad
                  <input
                    required
                    className={`${inputCls} mt-1`}
                    value={dataForm.locality}
                    onChange={(e) =>
                      setDataForm({ ...dataForm, locality: e.target.value })
                    }
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Provincia
                  <input
                    required
                    className={`${inputCls} mt-1`}
                    value={dataForm.province}
                    onChange={(e) =>
                      setDataForm({ ...dataForm, province: e.target.value })
                    }
                  />
                </label>
              </div>
              <label className="block text-sm text-[var(--color-muted)]">
                Notas
                <textarea
                  rows={4}
                  className={`${inputCls} mt-1 resize-none`}
                  value={dataForm.notes ?? ""}
                  onChange={(e) =>
                    setDataForm({ ...dataForm, notes: e.target.value })
                  }
                />
              </label>
              <button
                type="submit"
                disabled={savingData}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                {savingData ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar
              </button>
            </form>
          ) : null}

          {tab === "contrato" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                <h2 className="font-medium text-[var(--color-text)]">Contratos</h2>
                {leases.length === 0 ? (
                  <p className="mt-3 text-sm text-[var(--color-muted)]">
                    Sin contratos registrados.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--color-border)]">
                    {leases.map((l) => (
                      <li key={l.id} className="py-3 first:pt-0">
                        <p className="font-medium text-[var(--color-text)]">
                          {leaseKindLabels[l.kind] ?? l.kind} ·{" "}
                          {leaseStatusLabels[l.status] ?? l.status}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {formatDate(l.startDate)}
                          {l.endDate ? ` – ${formatDate(l.endDate)}` : ""} ·{" "}
                          {formatMoney(l.monthlyAmount)}/mes
                        </p>
                        {l.occupants.length > 0 ? (
                          <ul className="mt-2 space-y-1 text-xs text-[var(--color-muted)]">
                            {l.occupants.map((o) => (
                              <li key={o.occupant.id}>
                                {o.occupant.fullName}
                                {o.occupant.phone
                                  ? ` · ${o.occupant.phone}`
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <div className="space-y-6">
                <form
                  onSubmit={createLease}
                  className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                >
                  <h2 className="font-medium text-[var(--color-text)]">Nuevo contrato</h2>
                  <label className="block text-sm text-[var(--color-muted)]">
                    Tipo
                    <select
                      className={`${inputCls} mt-1`}
                      value={leaseForm.kind}
                      onChange={(e) =>
                        setLeaseForm({ ...leaseForm, kind: e.target.value })
                      }
                    >
                      {Object.entries(leaseKindLabels).map(([v, label]) => (
                          <option key={v} value={v}>
                            {label}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm text-[var(--color-muted)]">
                      Inicio
                      <input
                        type="date"
                        required
                        className={`${inputCls} mt-1`}
                        value={leaseForm.startDate}
                        onChange={(e) =>
                          setLeaseForm({
                            ...leaseForm,
                            startDate: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Fin (opcional)
                      <input
                        type="date"
                        className={`${inputCls} mt-1`}
                        value={leaseForm.endDate}
                        onChange={(e) =>
                          setLeaseForm({
                            ...leaseForm,
                            endDate: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm text-[var(--color-muted)]">
                      Monto mensual
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className={`${inputCls} mt-1`}
                        value={leaseForm.monthlyAmount}
                        onChange={(e) =>
                          setLeaseForm({
                            ...leaseForm,
                            monthlyAmount: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Día de vencimiento
                      <input
                        type="number"
                        min={1}
                        max={31}
                        className={`${inputCls} mt-1`}
                        value={leaseForm.paymentDueDay}
                        onChange={(e) =>
                          setLeaseForm({
                            ...leaseForm,
                            paymentDueDay: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                  {leaseForm.kind === "RENTAL" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm text-[var(--color-muted)]">
                        Frecuencia ajuste IPC (meses)
                        <input
                          type="number"
                          min={1}
                          className={`${inputCls} mt-1`}
                          value={leaseForm.adjustmentFrequencyMonths}
                          onChange={(e) =>
                            setLeaseForm({
                              ...leaseForm,
                              adjustmentFrequencyMonths: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="block text-sm text-[var(--color-muted)]">
                        Próximo ajuste
                        <input
                          type="date"
                          className={`${inputCls} mt-1`}
                          value={leaseForm.nextAdjustmentDate}
                          onChange={(e) =>
                            setLeaseForm({
                              ...leaseForm,
                              nextAdjustmentDate: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  ) : null}
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
                  >
                    Crear contrato
                  </button>
                </form>
                {leases.length > 0 ? (
                  <form
                    onSubmit={addOccupant}
                    className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                  >
                    <h2 className="font-medium text-[var(--color-text)]">Agregar ocupante</h2>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Contrato
                      <select
                        className={`${inputCls} mt-1`}
                        value={occupantForm.leaseId}
                        onChange={(e) =>
                          setOccupantForm({
                            ...occupantForm,
                            leaseId: e.target.value,
                          })
                        }
                      >
                        {leases.map((l) => (
                          <option key={l.id} value={l.id}>
                            {leaseKindLabels[l.kind]} ·{" "}
                            {formatDate(l.startDate)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <input
                      required
                      placeholder="Nombre completo"
                      className={inputCls}
                      value={occupantForm.fullName}
                      onChange={(e) =>
                        setOccupantForm({
                          ...occupantForm,
                          fullName: e.target.value,
                        })
                      }
                    />
                    <button
                      type="submit"
                      className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-soft)]"
                    >
                      Agregar
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          ) : null}

          {tab === "pagos" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                <h2 className="font-medium text-[var(--color-text)]">Historial</h2>
                {payments.length === 0 ? (
                  <p className="mt-3 text-sm text-[var(--color-muted)]">Sin pagos.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--color-border)]">
                    {payments.map((p) => (
                      <li key={p.id} className="py-3 text-sm">
                        <p className="text-[var(--color-text)]">
                          {p.period} · {formatMoney(p.baseAmount)}
                          {Number(p.penaltyAmount) > 0
                            ? ` (+${formatMoney(p.penaltyAmount)})`
                            : ""}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {formatDate(p.paidAt)}
                          {p.method ? ` · ${p.method}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <form
                onSubmit={createPayment}
                className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
              >
                <h2 className="font-medium text-[var(--color-text)]">Registrar pago</h2>
                {leases.length === 0 ? (
                  <p className="text-sm text-[var(--color-muted)]">
                    Creá un contrato antes de registrar pagos.
                  </p>
                ) : (
                  <>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Contrato
                      <select
                        required
                        className={`${inputCls} mt-1`}
                        value={paymentForm.leaseId}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            leaseId: e.target.value,
                          })
                        }
                      >
                        {leases.map((l) => (
                          <option key={l.id} value={l.id}>
                            {formatDate(l.startDate)} ·{" "}
                            {formatMoney(l.monthlyAmount)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Período (AAAA-MM)
                      <input
                        required
                        pattern="\d{4}-\d{2}"
                        className={`${inputCls} mt-1`}
                        value={paymentForm.period}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            period: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Fecha de pago
                      <input
                        type="date"
                        required
                        className={`${inputCls} mt-1`}
                        value={paymentForm.paidAt}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            paidAt: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="block text-sm text-[var(--color-muted)]">
                      Monto
                      <input
                        type="number"
                        required
                        min={0}
                        step="0.01"
                        className={`${inputCls} mt-1`}
                        value={paymentForm.baseAmount}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            baseAmount: e.target.value,
                          })
                        }
                      />
                    </label>
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
                    >
                      Registrar
                    </button>
                  </>
                )}
              </form>
            </div>
          ) : null}

          {tab === "gastos" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                <h2 className="font-medium text-[var(--color-text)]">Gastos</h2>
                {expenses.length === 0 ? (
                  <p className="mt-3 text-sm text-[var(--color-muted)]">Sin gastos.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--color-border)]">
                    {expenses.map((ex) => (
                      <li key={ex.id} className="py-3 text-sm">
                        <p className="text-[var(--color-text)]">
                          {ex.category} · {formatMoney(ex.amount)}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {formatDate(ex.spentAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <form
                onSubmit={createExpense}
                className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
              >
                <h2 className="font-medium text-[var(--color-text)]">Nuevo gasto</h2>
                <input
                  type="date"
                  required
                  className={inputCls}
                  value={expenseForm.spentAt}
                  onChange={(e) =>
                    setExpenseForm({
                      ...expenseForm,
                      spentAt: e.target.value,
                    })
                  }
                />
                <input
                  required
                  placeholder="Categoría"
                  className={inputCls}
                  value={expenseForm.category}
                  onChange={(e) =>
                    setExpenseForm({
                      ...expenseForm,
                      category: e.target.value,
                    })
                  }
                />
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  placeholder="Monto"
                  className={inputCls}
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm({
                      ...expenseForm,
                      amount: e.target.value,
                    })
                  }
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
                >
                  Guardar gasto
                </button>
              </form>
            </div>
          ) : null}

          {tab === "documentos" ? (
            <div className="space-y-6">
              <form
                onSubmit={uploadDocument}
                className="flex flex-wrap items-end gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
              >
                <label className="block text-sm text-[var(--color-muted)]">
                  Categoría
                  <select
                    className={`${inputCls} mt-1 min-w-[140px]`}
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                  >
                    {Object.entries(documentCategoryLabels).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block flex-1 text-sm text-[var(--color-muted)]">
                  Archivo (imagen o PDF, máx. 10 MB)
                  <input
                    name="file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    required
                    className="mt-1 block w-full text-sm text-[var(--color-muted)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--color-accent-soft)] file:px-3 file:py-2 file:text-sm file:text-[var(--color-text)]"
                  />
                </label>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Subir
                </button>
              </form>
              {documents.length === 0 ? (
                <p className="text-sm text-[var(--color-muted)]">Sin documentos.</p>
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                    >
                      <p className="truncate text-sm font-medium text-[var(--color-text)]">
                        {doc.originalName}
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {documentCategoryLabels[doc.category] ?? doc.category} ·{" "}
                        {formatDate(doc.createdAt)}
                      </p>
                      <div className="mt-3">
                        <DocumentFilePreview
                          documentId={doc.id}
                          mimeType={doc.mimeType}
                          originalName={doc.originalName}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void removeDocument(doc.id)}
                        className="mt-3 text-xs text-[var(--color-danger)] hover:underline"
                      >
                        Eliminar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
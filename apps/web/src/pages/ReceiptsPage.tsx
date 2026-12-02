import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  FileText,
  Loader2,
  Printer,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { apiFetch } from "../lib/api";
import { formatDate, formatDateInput, formatMoney } from "../lib/format";
import { useToastOn } from "../lib/toast";

type ReconStatus = "RECONCILED" | "PENDING_RECEIPT" | "UNPAID";

type ReconRow = {
  leaseId: string;
  propertyId: string;
  propertyName: string;
  address: string;
  tenantName: string;
  period: string;
  accrued: string;
  collected: string;
  paymentId: string | null;
  receiptId: string | null;
  receiptNumber: string | null;
  method: string | null;
  paidAt: string | null;
  status: ReconStatus;
};

type ReconResponse = {
  summary: { reconciled: number; pendingReceipt: number; unpaid: number };
  rows: ReconRow[];
  range: { from: string; to: string };
};

type ReceiptDetail = {
  id: string;
  number: string;
  issuedAt: string;
  payment: {
    id: string;
    period: string;
    paidAt: string;
    baseAmount: string;
    penaltyAmount: string;
    method: string | null;
    total: string;
  };
  property: {
    id: string;
    name: string;
    address: string;
    locality: string;
    province: string;
  };
  tenants: { fullName: string; documentId: string | null }[];
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

const STATUS_LABEL: Record<ReconStatus, string> = {
  RECONCILED: "Conciliado",
  PENDING_RECEIPT: "Pendiente de Recibo",
  UNPAID: "Impago",
};

function statusBadgeClass(status: ReconStatus): string {
  if (status === "RECONCILED") {
    return "bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "PENDING_RECEIPT") {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
  return "bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
}

function dueDayLabel(period: string): string {
  const [y, m] = period.split("-");
  return `10/${m}/${y}`;
}

export function ReceiptsPage() {
  const [data, setData] = useState<ReconResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [payRow, setPayRow] = useState<ReconRow | null>(null);
  const [payForm, setPayForm] = useState({
    paidAt: formatDateInput(new Date().toISOString()),
    baseAmount: "",
    penaltyAmount: "0",
    method: "Transferencia Bancaria",
    emitReceipt: true,
  });
  const [payError, setPayError] = useState<string | null>(null);
  const [paySaving, setPaySaving] = useState(false);

  const [preview, setPreview] = useState<ReceiptDetail | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useToastOn(okMsg, "success");
  useToastOn(error, "error");
  useToastOn(payError, "error");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/receipts/reconciliation?monthsBack=6");
      if (!res.ok) {
        setError("No se pudo cargar la conciliación");
        return;
      }
      setData((await res.json()) as ReconResponse);
    } catch {
      setError("No se pudo cargar la conciliación");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openPayModal = (row: ReconRow) => {
    setPayRow(row);
    setPayError(null);
    setPayForm({
      paidAt: formatDateInput(new Date().toISOString()),
      baseAmount: row.accrued,
      penaltyAmount: "0",
      method: "Transferencia Bancaria",
      emitReceipt: true,
    });
  };

  const totalCollected = useMemo(() => {
    const base = Number(payForm.baseAmount) || 0;
    const pen = Number(payForm.penaltyAmount) || 0;
    return (base + pen).toFixed(2);
  }, [payForm.baseAmount, payForm.penaltyAmount]);

  const confirmPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payRow) return;
    setPaySaving(true);
    setPayError(null);
    try {
      const res = await apiFetch("/payments", {
        method: "POST",
        body: JSON.stringify({
          leaseId: payRow.leaseId,
          period: payRow.period,
          paidAt: payForm.paidAt,
          baseAmount: Number(payForm.baseAmount),
          penaltyAmount: Number(payForm.penaltyAmount || 0),
          method: payForm.method.trim() || undefined,
          emitReceipt: payForm.emitReceipt,
        }),
      });
      if (res.status === 409) {
        setPayError("Ya existe un pago para ese período");
        return;
      }
      if (!res.ok) {
        setPayError("No se pudo registrar el pago");
        return;
      }
      const created = (await res.json()) as {
        receipt?: { id: string; number: string } | null;
      };
      setPayRow(null);
      setOkMsg(
        created.receipt
          ? `Cobro registrado · Recibo ${created.receipt.number}`
          : "Cobro registrado",
      );
      await load();
      if (created.receipt?.id) {
        await openReceipt(created.receipt.id);
      }
    } catch {
      setPayError("No se pudo registrar el pago");
    } finally {
      setPaySaving(false);
    }
  };

  const emitReceipt = async (row: ReconRow) => {
    if (!row.paymentId) return;
    setBusyId(row.paymentId);
    setError(null);
    try {
      const res = await apiFetch("/receipts", {
        method: "POST",
        body: JSON.stringify({ paymentId: row.paymentId }),
      });
      if (res.status === 409) {
        const body = (await res.json()) as { receipt?: { id: string } };
        setOkMsg("El recibo ya existía");
        if (body.receipt?.id) await openReceipt(body.receipt.id);
        await load();
        return;
      }
      if (!res.ok) {
        setError("No se pudo emitir el recibo");
        return;
      }
      const receipt = (await res.json()) as { id: string; number: string };
      setOkMsg(`Recibo emitido: ${receipt.number}`);
      await load();
      await openReceipt(receipt.id);
    } catch {
      setError("No se pudo emitir el recibo");
    } finally {
      setBusyId(null);
    }
  };

  const openReceipt = async (receiptId: string) => {
    setPreviewLoading(true);
    setPreview(null);
    try {
      const res = await apiFetch(`/receipts/${receiptId}`);
      if (!res.ok) {
        setError("No se pudo cargar el recibo");
        return;
      }
      setPreview((await res.json()) as ReceiptDetail);
    } catch {
      setError("No se pudo cargar el recibo");
    } finally {
      setPreviewLoading(false);
    }
  };

  const printReceipt = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <h1 className="font-serif text-3xl font-semibold text-[var(--color-text)]">
          Conciliación de Pagos y Recibos
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Auditoría cruzada entre alquileres devengados, cobranzas ingresadas y
          recibos oficiales emitidos.
        </p>
      </motion.header>

      {data ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryCard
            label="Períodos conciliados"
            value={data.summary.reconciled}
            tone="success"
          />
          <SummaryCard
            label="Cobrados sin recibo"
            value={data.summary.pendingReceipt}
            tone="warning"
          />
          <SummaryCard
            label="Devengados impagos"
            value={data.summary.unpaid}
            tone="danger"
          />
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--color-shadow)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-[var(--color-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando conciliación…
          </div>
        ) : !data || data.rows.length === 0 ? (
          <div className="px-4 py-16 text-center text-sm text-[var(--color-muted)]">
            No hay períodos para conciliar en el rango actual.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  <th className="px-4 py-3 font-medium">Período</th>
                  <th className="px-4 py-3 font-medium">Propiedad</th>
                  <th className="px-4 py-3 font-medium">Devengado</th>
                  <th className="px-4 py-3 font-medium">Cobrado</th>
                  <th className="px-4 py-3 font-medium">Nº Recibo</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const key = `${row.leaseId}-${row.period}`;
                  const collectedPositive = Number(row.collected) > 0;
                  return (
                    <tr
                      key={key}
                      className="border-b border-[var(--color-border)]/70 last:border-0"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-[var(--color-text)]">
                        {row.period}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--color-text)]">
                          {row.propertyName}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {row.tenantName}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[var(--color-text)]">
                        {formatMoney(row.accrued)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 ${
                          collectedPositive
                            ? "font-semibold text-[var(--color-success)]"
                            : "text-[var(--color-muted)]"
                        }`}
                      >
                        {formatMoney(row.collected)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[var(--color-text)]">
                        {row.receiptNumber ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(row.status)}`}
                        >
                          {STATUS_LABEL[row.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {row.status === "RECONCILED" && row.receiptId ? (
                          <button
                            type="button"
                            className="ui-btn-ghost px-3 py-1.5 text-xs"
                            onClick={() => void openReceipt(row.receiptId!)}
                          >
                            Ver Recibo
                          </button>
                        ) : null}
                        {row.status === "PENDING_RECEIPT" ? (
                          <button
                            type="button"
                            disabled={busyId === row.paymentId}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-55"
                            onClick={() => void emitReceipt(row)}
                          >
                            {busyId === row.paymentId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            Emitir y Conciliar
                          </button>
                        ) : null}
                        {row.status === "UNPAID" ? (
                          <button
                            type="button"
                            className="ui-btn-success px-3 py-1.5 text-xs"
                            onClick={() => openPayModal(row)}
                          >
                            Registrar Pago
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AnimatePresence>
        {payRow ? (
          <ModalShell
            title="Registrar Pago de Alquiler"
            onClose={() => setPayRow(null)}
            headerClass="bg-[var(--color-success)] text-white"
          >
            <form onSubmit={confirmPayment} className="space-y-4">
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-4 py-3">
                <p className="font-medium text-[var(--color-text)]">
                  {payRow.propertyName}
                </p>
                <p className="text-sm text-[var(--color-muted)]">
                  {payRow.tenantName}
                </p>
              </div>

              {payError ? (
                <p className="rounded-lg border border-red-400/30 bg-red-950/20 px-3 py-2 text-sm text-red-600 dark:text-red-200">
                  {payError}
                </p>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm text-[var(--color-muted)]">
                  Período abonado (AAAA-MM)
                  <input
                    readOnly
                    className={`${inputCls} mt-1 w-full opacity-80`}
                    value={payRow.period}
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Fecha efectiva de pago
                  <input
                    required
                    type="date"
                    className={`${inputCls} mt-1 w-full`}
                    value={payForm.paidAt}
                    onChange={(e) =>
                      setPayForm((f) => ({ ...f, paidAt: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Monto base alquiler ($)
                  <input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    className={`${inputCls} mt-1 w-full`}
                    value={payForm.baseAmount}
                    onChange={(e) =>
                      setPayForm((f) => ({ ...f, baseAmount: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Punitorios por mora ($)
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    className={`${inputCls} mt-1 w-full`}
                    value={payForm.penaltyAmount}
                    onChange={(e) =>
                      setPayForm((f) => ({
                        ...f,
                        penaltyAmount: e.target.value,
                      }))
                    }
                  />
                </label>
              </div>

              <p className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                Vencimiento de referencia: {dueDayLabel(payRow.period)}. Ajustá
                punitorios si corresponde.
              </p>

              <label className="block text-sm text-[var(--color-muted)]">
                Medio de pago
                <select
                  className={`${inputCls} mt-1 w-full`}
                  value={payForm.method}
                  onChange={(e) =>
                    setPayForm((f) => ({ ...f, method: e.target.value }))
                  }
                >
                  <option>Transferencia Bancaria</option>
                  <option>Efectivo en Tesorería</option>
                  <option>Cheque</option>
                  <option>Otro</option>
                </select>
              </label>

              <div className="rounded-lg border border-[var(--color-success)]/30 bg-[var(--color-success-soft)] px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  Total cobrado ($)
                </p>
                <p className="text-lg font-semibold text-[var(--color-success)]">
                  {totalCollected}
                </p>
              </div>

              <label className="flex items-start gap-2 text-sm text-[var(--color-text)]">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={payForm.emitReceipt}
                  onChange={(e) =>
                    setPayForm((f) => ({
                      ...f,
                      emitReceipt: e.target.checked,
                    }))
                  }
                />
                <span>
                  Emitir recibo oficial automáticamente y conciliar
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="ui-btn-ghost"
                  onClick={() => setPayRow(null)}
                  disabled={paySaving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="ui-btn-success"
                  disabled={paySaving}
                >
                  {paySaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Confirmar Cobro
                </button>
              </div>
            </form>
          </ModalShell>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {previewLoading || preview ? (
          <ModalShell
            title="Vista Previa de Recibo Oficial"
            onClose={() => {
              setPreview(null);
              setPreviewLoading(false);
            }}
            wide
            headerActions={
              preview ? (
                <button
                  type="button"
                  onClick={printReceipt}
                  className="ui-btn-primary px-3 py-1.5 text-xs print:hidden"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / Guardar PDF
                </button>
              ) : null
            }
          >
            {previewLoading || !preview ? (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--color-muted)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando recibo…
              </div>
            ) : (
              <article
                id="receipt-print"
                className="mx-auto max-w-2xl rounded-lg border border-slate-200 bg-white p-8 text-slate-900 shadow-sm"
              >
                <header className="border-b border-slate-200 pb-4 text-center">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Administración Patrimonial Institucional
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Gestión de Inmuebles, Alquileres y Comodatos
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <span className="rounded bg-slate-900 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white">
                      Recibo X
                    </span>
                    <span className="font-mono text-sm font-semibold">
                      {preview.number}
                    </span>
                    <span className="text-sm text-slate-500">
                      {formatDate(preview.issuedAt)}
                    </span>
                  </div>
                </header>

                <div className="mt-5 space-y-1 text-sm">
                  <p>
                    <span className="text-slate-500">Recibido de: </span>
                    <strong>
                      {preview.tenants.length
                        ? preview.tenants
                            .map((t) =>
                              t.documentId
                                ? `${t.fullName} (DNI/CUIT: ${t.documentId})`
                                : t.fullName,
                            )
                            .join(", ")
                        : "Sin ocupante registrado"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">En concepto de: </span>
                    <strong>
                      {preview.property.name} — {preview.property.address},{" "}
                      {preview.property.locality}
                    </strong>
                  </p>
                </div>

                <table className="mt-6 w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                      <th className="py-2 font-medium">Concepto</th>
                      <th className="py-2 font-medium">Período</th>
                      <th className="py-2 text-right font-medium">Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="py-2.5">Canon Locativo Mensual</td>
                      <td className="py-2.5">{preview.payment.period}</td>
                      <td className="py-2.5 text-right">
                        {formatMoney(preview.payment.baseAmount)}
                      </td>
                    </tr>
                    {Number(preview.payment.penaltyAmount) > 0 ? (
                      <tr className="border-b border-slate-100 text-red-600">
                        <td className="py-2.5">
                          Intereses Punitorios por Mora
                        </td>
                        <td className="py-2.5">{preview.payment.period}</td>
                        <td className="py-2.5 text-right">
                          {formatMoney(preview.payment.penaltyAmount)}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>

                <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-4">
                  <div>
                    <p className="text-sm font-semibold">
                      TOTAL RECIBIDO
                      {preview.payment.method
                        ? ` (${preview.payment.method})`
                        : ""}
                      : {formatMoney(preview.payment.total)}
                    </p>
                    <p className="mt-2 flex items-center gap-2 text-sm text-emerald-700">
                      <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                      Pago Conciliado en Tesorería
                    </p>
                  </div>
                  <div className="min-w-[160px] border-t border-slate-400 pt-2 text-center text-xs text-slate-500">
                    Firma y Sello Tesorería
                  </div>
                </div>
              </article>
            )}
          </ModalShell>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "danger";
}) {
  const border =
    tone === "success"
      ? "border-[var(--color-success)]/40"
      : tone === "warning"
        ? "border-amber-500/50"
        : "border-[var(--color-danger)]/40";
  const valueColor =
    tone === "success"
      ? "text-[var(--color-success)]"
      : tone === "warning"
        ? "text-amber-600 dark:text-amber-300"
        : "text-[var(--color-danger)]";

  return (
    <motion.div
      className={`rounded-xl border bg-[var(--color-surface)] px-4 py-4 shadow-[var(--color-shadow)] ${border}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
        {label}
      </p>
      <p className={`mt-1 text-3xl font-semibold ${valueColor}`}>{value}</p>
    </motion.div>
  );
}

function ModalShell({
  title,
  onClose,
  children,
  headerClass,
  headerActions,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  headerClass?: string;
  headerActions?: ReactNode;
  wide?: boolean;
}) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 px-4 py-10 print:static print:bg-transparent print:p-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl print:max-w-none print:border-0 print:shadow-none`}
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3 print:hidden ${headerClass ?? "border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]"}`}
        >
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 opacity-80" />
            <h2 className="text-sm font-semibold">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 opacity-80 transition hover:bg-black/10 hover:opacity-100"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="p-5 print:p-0">{children}</div>
      </motion.div>
    </motion.div>
  );
}

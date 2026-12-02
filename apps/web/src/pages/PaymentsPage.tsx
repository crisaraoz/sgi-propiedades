import { motion } from "framer-motion";
import { CreditCard, Loader2, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { PropertyRecord } from "../components/properties/PropertyCreateDrawer";
import { EmptyState } from "../components/EmptyState";
import { apiFetch } from "../lib/api";
import { useToastOn } from "../lib/toast";
import { formatDate, formatDateInput, formatMoney } from "../lib/format";

type Lease = {
  id: string;
  status: string;
  startDate: string;
  monthlyAmount: string;
};

type Payment = {
  id: string;
  leaseId: string;
  propertyId: string;
  period: string;
  paidAt: string;
  baseAmount: string;
  penaltyAmount: string;
  method: string | null;
};

const cardMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

const inputCls =
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-input)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25";

function currentMonthPeriod(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

async function findPropertyIdForLease(
  properties: PropertyRecord[],
  leaseId: string,
): Promise<string | null> {
  const results = await Promise.all(
    properties.map(async (p) => {
      const res = await apiFetch(
        `/leases?propertyId=${encodeURIComponent(p.id)}`,
      );
      if (!res.ok) return null;
      const leases = (await res.json()) as Lease[];
      return leases.some((l) => l.id === leaseId) ? p.id : null;
    }),
  );
  return results.find((id) => id !== null) ?? null;
}

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const urlLeaseId = searchParams.get("leaseId") ?? "";
  const urlPeriod = searchParams.get("period") ?? "";

  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [periodFilter, setPeriodFilter] = useState(urlPeriod);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadingProps, setLoadingProps] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(
    Boolean(urlLeaseId || urlPeriod),
  );

  useToastOn(formOk, "success");
  useToastOn(formError, "error");

  const [paymentForm, setPaymentForm] = useState({
    leaseId: urlLeaseId,
    period: urlPeriod || currentMonthPeriod(),
    paidAt: formatDateInput(new Date().toISOString()),
    baseAmount: "",
    penaltyAmount: "0",
    method: "",
  });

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
        const list = (await res.json()) as PropertyRecord[];
        if (!cancelled) {
          setProperties(list);
          if (urlLeaseId && list.length > 0) {
            const pid = await findPropertyIdForLease(list, urlLeaseId);
            if (pid && !cancelled) setPropertyId(pid);
          }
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
  }, [urlLeaseId]);

  const loadPaymentsData = useCallback(async () => {
    setLoadingData(true);
    setError(null);
    try {
      const payUrl = propertyId
        ? `/payments?propertyId=${encodeURIComponent(propertyId)}`
        : "/payments";
      const requests: Promise<Response>[] = [apiFetch(payUrl)];
      if (propertyId) {
        requests.push(
          apiFetch(`/leases?propertyId=${encodeURIComponent(propertyId)}`),
        );
      }
      const [payRes, leaseRes] = await Promise.all(requests);
      if (payRes.ok) {
        setPayments((await payRes.json()) as Payment[]);
      } else {
        setPayments([]);
        setError("No se pudieron cargar los pagos");
      }
      if (propertyId && leaseRes) {
        if (leaseRes.ok) {
          setLeases((await leaseRes.json()) as Lease[]);
        } else {
          setLeases([]);
        }
      } else {
        setLeases([]);
      }
    } catch {
      setPayments([]);
      setError("No se pudieron cargar los pagos");
    } finally {
      setLoadingData(false);
    }
  }, [propertyId]);

  useEffect(() => {
    void loadPaymentsData();
  }, [loadPaymentsData]);

  const activeLease = useMemo(
    () => leases.find((l) => l.status === "ACTIVE"),
    [leases],
  );

  useEffect(() => {
    if (urlLeaseId) return;
    const leaseId = activeLease?.id ?? leases[0]?.id ?? "";
    setPaymentForm((f) => (f.leaseId ? f : { ...f, leaseId }));
  }, [activeLease, leases, urlLeaseId]);

  useEffect(() => {
    const lease =
      leases.find((l) => l.id === paymentForm.leaseId) ?? activeLease;
    if (lease && !paymentForm.baseAmount) {
      setPaymentForm((f) => ({ ...f, baseAmount: lease.monthlyAmount }));
    }
  }, [activeLease, leases, paymentForm.leaseId, paymentForm.baseAmount]);

  const propertyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of properties) map.set(p.id, p.name);
    return map;
  }, [properties]);

  const filteredPayments = useMemo(() => {
    const p = periodFilter.trim();
    if (!p) return payments;
    return payments.filter((pay) => pay.period === p);
  }, [payments, periodFilter]);

  const createPayment = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormOk(null);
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
      setFormError("Ya existe un pago para ese período");
      return;
    }
    if (!res.ok) {
      setFormError("No se pudo registrar el pago");
      return;
    }
    setFormOk("Pago registrado");
    await loadPaymentsData();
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
            Pagos
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Todos los pagos; filtrá por propiedad o período si querés
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Ocultar formulario" : "Registrar pago"}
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
        <label className="block min-w-[160px] text-sm text-[var(--color-muted)]">
          Período (AAAA-MM)
          <input
            pattern="\d{4}-\d{2}"
            placeholder="Ej. 2026-01"
            className={`${inputCls} mt-1 w-full`}
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
          />
        </label>
      </div>

      {showForm ? (
        <motion.form
          onSubmit={createPayment}
          className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
          {...cardMotion}
          transition={{ duration: 0.35 }}
        >
          <h2 className="flex items-center gap-2 font-medium text-[var(--color-text)]">
            <CreditCard className="h-4 w-4 text-[var(--color-accent)]" />
            Nuevo pago
          </h2>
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
          {!propertyId ? (
            <p className="text-sm text-[var(--color-muted)]">
              Elegí una propiedad en los filtros para cargar los contratos.
            </p>
          ) : leases.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">
              Esta propiedad no tiene contratos.{" "}
              <Link
                to={`/properties/${propertyId}?tab=contrato`}
                className="text-[var(--color-accent)] underline-offset-2 hover:underline"
              >
                Crear contrato
              </Link>
            </p>
          ) : (
            <>
              <label className="block text-sm text-[var(--color-muted)]">
                Contrato
                <select
                  required
                  className={`${inputCls} mt-1 w-full`}
                  value={paymentForm.leaseId}
                  onChange={(e) =>
                    setPaymentForm({
                      ...paymentForm,
                      leaseId: e.target.value,
                      baseAmount:
                        leases.find((l) => l.id === e.target.value)
                          ?.monthlyAmount ?? paymentForm.baseAmount,
                    })
                  }
                >
                  {leases.map((l) => (
                    <option key={l.id} value={l.id}>
                      {formatDate(l.startDate)} · {formatMoney(l.monthlyAmount)}
                      {l.status === "ACTIVE" ? " · activo" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <motion.div className="grid gap-3 sm:grid-cols-2" {...cardMotion}>
                <label className="block text-sm text-[var(--color-muted)]">
                  Período (AAAA-MM)
                  <input
                    required
                    pattern="\d{4}-\d{2}"
                    className={`${inputCls} mt-1 w-full`}
                    value={paymentForm.period}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, period: e.target.value })
                    }
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Fecha de pago
                  <input
                    type="date"
                    required
                    className={`${inputCls} mt-1 w-full`}
                    value={paymentForm.paidAt}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, paidAt: e.target.value })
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
                    className={`${inputCls} mt-1 w-full`}
                    value={paymentForm.baseAmount}
                    onChange={(e) =>
                      setPaymentForm({
                        ...paymentForm,
                        baseAmount: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="block text-sm text-[var(--color-muted)]">
                  Medio (opcional)
                  <input
                    className={`${inputCls} mt-1 w-full`}
                    value={paymentForm.method}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, method: e.target.value })
                    }
                  />
                </label>
              </motion.div>
              <button
                type="submit"
                className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
              >
                Guardar pago
              </button>
            </>
          )}
        </motion.form>
      ) : null}

      <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h2 className="font-medium text-[var(--color-text)]">
          Listado{" "}
          <span className="text-sm font-normal text-[var(--color-muted)]">
            ({filteredPayments.length})
          </span>
        </h2>
        {loadingProps || loadingData ? (
          <div className="flex justify-center py-12 text-[var(--color-muted)]">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : error ? (
          <p className="mt-3 rounded-lg border border-[color-mix(in_srgb,var(--color-danger)_35%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        ) : filteredPayments.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={
              periodFilter.trim() || propertyId
                ? "Sin pagos con esos filtros"
                : "Sin pagos registrados"
            }
            description={
              periodFilter.trim() || propertyId
                ? "Ajustá propiedad o período, o registrá un cobro."
                : "Los pagos aparecerán aquí cuando los registres."
            }
          />
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {filteredPayments.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <p className="text-[var(--color-text)]">
                    {p.period} · {formatMoney(p.baseAmount)}
                    {Number(p.penaltyAmount) > 0
                      ? ` (+${formatMoney(p.penaltyAmount)})`
                      : ""}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {propertyNameById.get(p.propertyId) ?? "Propiedad"} ·{" "}
                    {formatDate(p.paidAt)}
                    {p.method ? ` · ${p.method}` : ""}
                  </p>
                </div>
                <Link
                  to={`/properties/${p.propertyId}?tab=pagos`}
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
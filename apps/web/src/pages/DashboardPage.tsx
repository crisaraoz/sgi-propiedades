import { motion } from "framer-motion";
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CircleDollarSign,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";

type PendingItem = {
  leaseId: string;
  propertyId: string;
  propertyName: string;
  monthlyAmount: string;
  period: string;
};

type UpcomingItem = {
  leaseId: string;
  propertyId: string;
  propertyName: string;
  endDate: string;
  monthlyAmount: string;
};

type DashboardData = {
  month: string;
  activeProperties: number;
  expectedIncome: string;
  collected: string;
  pending: PendingItem[];
  upcomingLeaseEnds: UpcomingItem[];
};

function currentMonthValue(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}`;
}

function formatMoney(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n);
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-white/10 ${className}`}
      aria-hidden
    />
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

const cardMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

export function DashboardPage() {
  const [month, setMonth] = useState(currentMonthValue);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const res = await apiFetch(
          `/dashboard?month=${encodeURIComponent(month)}`,
        );
        if (!res.ok) {
          if (!cancelled) {
            setError(
              res.status === 400
                ? "Período inválido"
                : "No se pudo cargar el resumen",
            );
            setData(null);
          }
          return;
        }
        const body = (await res.json()) as DashboardData;
        if (!cancelled) {
          setData(body);
        }
      } catch {
        if (!cancelled) {
          setError("No se pudo cargar el resumen");
          setData(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [month]);

  const collectionRate = useMemo(() => {
    if (!data) return null;
    const expected = Number(data.expectedIncome);
    const got = Number(data.collected);
    if (!expected || expected <= 0) return null;
    return Math.min(100, Math.round((got / expected) * 100));
  }, [data]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <motion.div
        role="alert"
        className="rounded-xl border border-red-400/30 bg-red-950/30 px-5 py-4 text-red-200"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        {error ?? "Error desconocido"}
      </motion.div>
    );
  }

  const kpis = [
    {
      label: "Propiedades activas",
      value: String(data.activeProperties),
      icon: Building2,
    },
    {
      label: "Ingreso esperado",
      value: formatMoney(data.expectedIncome),
      icon: TrendingUp,
    },
    {
      label: "Cobrado en el mes",
      value: formatMoney(data.collected),
      icon: CircleDollarSign,
    },
    {
      label: "Pendientes de cobro",
      value: String(data.pending.length),
      icon: AlertCircle,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <motion.header
        className="flex flex-wrap items-end justify-between gap-4"
        {...cardMotion}
        transition={{ duration: 0.4 }}
      >
        <div>
          <h1 className="font-serif text-3xl font-semibold text-white">
            Resumen
          </h1>
          <p className="mt-1 text-slate-400 capitalize">
            {formatMonthLabel(data.month)}
            {collectionRate != null ? (
              <span className="text-slate-500">
                {" "}
                · {collectionRate}% del esperado cobrado
              </span>
            ) : null}
          </p>
        </div>
        <label className="flex flex-col gap-1 text-sm text-slate-400">
          Período
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-white/10 bg-navy-900/50 px-3 py-2 text-sm text-white outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/25"
          />
        </label>
      </motion.header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi, i) => (
          <motion.div
            key={kpi.label}
            className="rounded-xl border border-white/10 bg-[var(--color-surface)] p-5 shadow-lg shadow-black/10 backdrop-blur-sm"
            {...cardMotion}
            transition={{ duration: 0.4, delay: 0.05 * i }}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm text-slate-400">{kpi.label}</p>
              <kpi.icon className="h-4 w-4 text-[var(--color-accent)]" />
            </div>
            <p className="mt-3 font-serif text-2xl font-semibold text-white">
              {kpi.value}
            </p>
          </motion.div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <motion.article
          className="rounded-xl border border-white/10 bg-[var(--color-surface)] p-5 backdrop-blur-sm"
          {...cardMotion}
          transition={{ duration: 0.45, delay: 0.15 }}
        >
          <header className="mb-4 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-amber-400/90" />
            <h2 className="font-medium text-white">Pendientes de cobro</h2>
          </header>
          {data.pending.length === 0 ? (
            <p className="text-sm text-slate-500">
              No hay alquileres sin pago en este período.
            </p>
          ) : (
            <ul className="divide-y divide-white/5">
              {data.pending.map((item) => (
                <li
                  key={item.leaseId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="font-medium text-slate-200">
                      {item.propertyName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatMoney(item.monthlyAmount)} · {item.period}
                    </p>
                  </div>
                  <Link
                    to={`/payments?leaseId=${encodeURIComponent(item.leaseId)}&period=${encodeURIComponent(item.period)}`}
                    className="shrink-0 rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
                  >
                    Registrar pago
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </motion.article>

        <motion.article
          className="rounded-xl border border-white/10 bg-[var(--color-surface)] p-5 backdrop-blur-sm"
          {...cardMotion}
          transition={{ duration: 0.45, delay: 0.2 }}
        >
          <header className="mb-4 flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[var(--color-accent)]" />
            <h2 className="font-medium text-white">Próximos vencimientos</h2>
          </header>
          {data.upcomingLeaseEnds.length === 0 ? (
            <p className="text-sm text-slate-500">
              No hay contratos que venzan en los próximos 90 días.
            </p>
          ) : (
            <ul className="divide-y divide-white/5">
              {data.upcomingLeaseEnds.map((item) => (
                <li key={item.leaseId} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/properties/${item.propertyId}`}
                    className="block rounded-lg transition hover:bg-white/5"
                  >
                    <p className="font-medium text-slate-200">
                      {item.propertyName}
                    </p>
                    <p className="text-xs text-slate-500">
                      Vence {formatDate(item.endDate)} ·{" "}
                      {formatMoney(item.monthlyAmount)}/mes
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </motion.article>
      </section>
    </div>
  );
}
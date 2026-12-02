export function periodKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function addMonthsToPeriod(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return periodKey(dt);
}

/** Períodos inclusivos hacia atrás desde endPeriod (cantidad = months). */
export function periodsEndingAt(endPeriod: string, months: number): string[] {
  const out: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    out.push(addMonthsToPeriod(endPeriod, -i));
  }
  return out;
}

/**
 * Acumulado compuesto: (∏(1 + v/100) - 1) * 100
 * Si falta algún mes del rango, se omite ese factor (no aborta).
 */
export function accumulateIpcPercent(
  variationByPeriod: Map<string, number>,
  endPeriod: string,
  months: number,
): { percent: number; periodsUsed: string[]; missing: string[] } {
  const periods = periodsEndingAt(endPeriod, months);
  const periodsUsed: string[] = [];
  const missing: string[] = [];
  let factor = 1;
  for (const p of periods) {
    const v = variationByPeriod.get(p);
    if (v === undefined || !Number.isFinite(v)) {
      missing.push(p);
      continue;
    }
    periodsUsed.push(p);
    factor *= 1 + v / 100;
  }
  const percent = Math.round((factor - 1) * 10000) / 100;
  return { percent, periodsUsed, missing };
}

export function applyIncrease(amount: number, percent: number): number {
  return Math.round(amount * (1 + percent / 100) * 100) / 100;
}

export function addMonthsToDate(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() < day) d.setDate(0);
  return d;
}

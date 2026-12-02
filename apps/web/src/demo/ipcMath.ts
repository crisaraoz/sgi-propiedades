export function periodKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function addMonthsToPeriod(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return periodKey(dt);
}

export function periodsEndingAt(endPeriod: string, months: number): string[] {
  const out: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    out.push(addMonthsToPeriod(endPeriod, -i));
  }
  return out;
}

export function accumulateIpcPercent(
  variationByPeriod: Map<string, number>,
  endPeriod: string,
  months: number,
): { percent: number; missing: string[] } {
  const periods = periodsEndingAt(endPeriod, months);
  const missing: string[] = [];
  let factor = 1;
  for (const p of periods) {
    const v = variationByPeriod.get(p);
    if (v === undefined || !Number.isFinite(v)) {
      missing.push(p);
      continue;
    }
    factor *= 1 + v / 100;
  }
  return {
    percent: Math.round((factor - 1) * 10000) / 100,
    missing,
  };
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

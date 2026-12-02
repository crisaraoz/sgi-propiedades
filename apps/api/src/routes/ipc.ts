import { Router } from "express";
import { LeaseKind, LeaseStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  accumulateIpcPercent,
  addMonthsToDate,
  applyIncrease,
  periodKey,
} from "../lib/ipc.js";

const periodSchema = z.string().regex(/^\d{4}-\d{2}$/);

const upsertIndexSchema = z.object({
  period: periodSchema,
  variationPercent: z.coerce.number(),
});

export const ipcRouter = Router();
ipcRouter.use(requireAuth);

async function loadVariationMap() {
  const rows = await prisma.ipcIndex.findMany();
  return new Map(rows.map((r) => [r.period, Number(r.variationPercent)]));
}

ipcRouter.get("/indices", async (_req, res, next) => {
  try {
    const rows = await prisma.ipcIndex.findMany({ orderBy: { period: "desc" } });
    res.json(
      rows.map((r) => ({
        id: r.id,
        period: r.period,
        variationPercent: r.variationPercent.toString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    );
  } catch (err) {
    next(err);
  }
});

ipcRouter.put("/indices", async (req, res, next) => {
  try {
    const parsed = upsertIndexSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const row = await prisma.ipcIndex.upsert({
      where: { period: parsed.data.period },
      create: {
        period: parsed.data.period,
        variationPercent: parsed.data.variationPercent,
      },
      update: { variationPercent: parsed.data.variationPercent },
    });
    res.json({
      id: row.id,
      period: row.period,
      variationPercent: row.variationPercent.toString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

ipcRouter.delete("/indices/:period", async (req, res, next) => {
  try {
    const period = req.params.period;
    if (!periodSchema.safeParse(period).success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const existing = await prisma.ipcIndex.findUnique({ where: { period } });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    await prisma.ipcIndex.delete({ where: { period } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

ipcRouter.get("/increases", async (req, res, next) => {
  try {
    const endPeriod =
      typeof req.query.endPeriod === "string" &&
      periodSchema.safeParse(req.query.endPeriod).success
        ? req.query.endPeriod
        : periodKey(new Date());

    const map = await loadVariationMap();
    const leases = await prisma.lease.findMany({
      where: {
        status: LeaseStatus.ACTIVE,
        kind: LeaseKind.RENTAL,
        adjustmentFrequencyMonths: { not: null },
        nextAdjustmentDate: { not: null },
        property: { deletedAt: null },
      },
      include: {
        property: true,
        occupants: { include: { occupant: true } },
      },
      orderBy: { nextAdjustmentDate: "asc" },
    });

    const rows = leases.map((lease) => {
      const freq = lease.adjustmentFrequencyMonths!;
      const { percent, periodsUsed, missing } = accumulateIpcPercent(
        map,
        endPeriod,
        freq,
      );
      const current = Number(lease.monthlyAmount);
      const calculated = applyIncrease(current, percent);
      const tenantName =
        lease.occupants.map((o) => o.occupant.fullName).join(", ") ||
        "Sin ocupante";
      return {
        leaseId: lease.id,
        propertyId: lease.propertyId,
        propertyName: lease.property.name,
        tenantName,
        frequencyMonths: freq,
        nextAdjustmentDate: lease.nextAdjustmentDate!.toISOString(),
        currentAmount: lease.monthlyAmount.toString(),
        suggestedPercent: percent,
        calculatedAmount: calculated.toFixed(2),
        periodsUsed,
        missingPeriods: missing,
      };
    });

    const windowMonths = Math.max(
      1,
      ...rows.map((r) => r.frequencyMonths),
      1,
    );
    const global = accumulateIpcPercent(map, endPeriod, Math.min(windowMonths, 6));

    res.json({
      endPeriod,
      accumulatedSample: global.percent,
      rows,
    });
  } catch (err) {
    next(err);
  }
});

ipcRouter.post("/increases/:leaseId/apply", async (req, res, next) => {
  try {
    const body = z
      .object({
        percent: z.coerce.number().optional(),
        endPeriod: periodSchema.optional(),
        newAmount: z.coerce.number().positive().optional(),
      })
      .safeParse(req.body ?? {});
    if (!body.success) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const lease = await prisma.lease.findUnique({
      where: { id: req.params.leaseId },
    });
    if (
      !lease ||
      lease.status !== LeaseStatus.ACTIVE ||
      !lease.adjustmentFrequencyMonths ||
      !lease.nextAdjustmentDate
    ) {
      return res.status(404).json({ error: "Not found" });
    }

    const endPeriod = body.data.endPeriod ?? periodKey(new Date());
    let percent = body.data.percent;
    if (percent === undefined) {
      const map = await loadVariationMap();
      percent = accumulateIpcPercent(
        map,
        endPeriod,
        lease.adjustmentFrequencyMonths,
      ).percent;
    }

    const current = Number(lease.monthlyAmount);
    const newAmount =
      body.data.newAmount ?? applyIncrease(current, percent);
    const nextDate = addMonthsToDate(
      lease.nextAdjustmentDate,
      lease.adjustmentFrequencyMonths,
    );

    const updated = await prisma.lease.update({
      where: { id: lease.id },
      data: {
        monthlyAmount: new Prisma.Decimal(newAmount),
        nextAdjustmentDate: nextDate,
      },
    });

    res.json({
      leaseId: updated.id,
      monthlyAmount: updated.monthlyAmount.toString(),
      nextAdjustmentDate: updated.nextAdjustmentDate?.toISOString() ?? null,
      appliedPercent: percent,
    });
  } catch (err) {
    next(err);
  }
});

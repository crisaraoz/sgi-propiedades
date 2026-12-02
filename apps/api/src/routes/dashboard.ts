import { Router } from "express";
import { z } from "zod";
import { LeaseKind, LeaseStatus, Prisma, PropertyStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/);

function currentMonth(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${month}`;
}

function decimalToNumber(value: Prisma.Decimal | null | undefined): number {
  if (value == null) return 0;
  return Number(value.toString());
}

function serializeExpense<T extends { amount: Prisma.Decimal }>(expense: T) {
  return { ...expense, amount: expense.amount.toString() };
}

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get("/", async (req, res, next) => {
  try {
    const month =
      typeof req.query.month === "string" && req.query.month.length > 0
        ? req.query.month
        : currentMonth();
    const parsed = monthSchema.safeParse(month);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const period = parsed.data;

    const now = new Date();
    const in90Days = new Date(now);
    in90Days.setDate(in90Days.getDate() + 90);

    const [
      activeProperties,
      incomeAgg,
      collectedAgg,
      activeRentalLeases,
      upcomingLeaseEnds,
      recentExpenses,
    ] = await Promise.all([
      prisma.property.count({
        where: { deletedAt: null, status: PropertyStatus.ACTIVE },
      }),
      prisma.lease.aggregate({
        where: {
          status: LeaseStatus.ACTIVE,
          kind: LeaseKind.RENTAL,
          property: { deletedAt: null },
        },
        _sum: { monthlyAmount: true },
      }),
      prisma.payment.aggregate({
        where: { period },
        _sum: { baseAmount: true, penaltyAmount: true },
      }),
      prisma.lease.findMany({
        where: {
          status: LeaseStatus.ACTIVE,
          kind: LeaseKind.RENTAL,
          property: { deletedAt: null },
        },
        include: {
          property: true,
          payments: { where: { period }, select: { id: true } },
        },
      }),
      prisma.lease.findMany({
        where: {
          status: LeaseStatus.ACTIVE,
          endDate: { not: null, gte: now, lte: in90Days },
          property: { deletedAt: null },
        },
        orderBy: { endDate: "asc" },
        include: { property: true },
      }),
      prisma.expense.findMany({
        orderBy: { spentAt: "desc" },
        take: 5,
        include: { property: true },
      }),
    ]);

    const expectedIncome = decimalToNumber(incomeAgg._sum.monthlyAmount);
    const collected =
      decimalToNumber(collectedAgg._sum.baseAmount) +
      decimalToNumber(collectedAgg._sum.penaltyAmount);

    const pending = activeRentalLeases
      .filter((lease) => lease.payments.length === 0)
      .map((lease) => ({
        leaseId: lease.id,
        propertyId: lease.propertyId,
        propertyName: lease.property.name,
        monthlyAmount: lease.monthlyAmount.toString(),
        period,
      }));

    const upcoming = upcomingLeaseEnds.map((lease) => ({
      leaseId: lease.id,
      propertyId: lease.propertyId,
      propertyName: lease.property.name,
      endDate: lease.endDate,
      monthlyAmount: lease.monthlyAmount.toString(),
    }));

    res.json({
      month: period,
      activeProperties,
      expectedIncome: expectedIncome.toString(),
      collected: collected.toString(),
      pending,
      upcomingLeaseEnds: upcoming,
      recentExpenses: recentExpenses.map(serializeExpense),
    });
  } catch (err) {
    next(err);
  }
});
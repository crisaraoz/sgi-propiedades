import { Router } from "express";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const BACKUP_VERSION = 1;

export const backupRouter = Router();
backupRouter.use(requireAuth);

backupRouter.get("/export", async (_req, res, next) => {
  try {
    const [
      properties,
      occupants,
      leases,
      leaseOccupants,
      payments,
      receipts,
      receiptSequence,
      expenses,
      ipcIndices,
    ] = await Promise.all([
      prisma.property.findMany(),
      prisma.occupant.findMany(),
      prisma.lease.findMany(),
      prisma.leaseOccupant.findMany(),
      prisma.payment.findMany(),
      prisma.receipt.findMany(),
      prisma.receiptSequence.findMany(),
      prisma.expense.findMany(),
      prisma.ipcIndex.findMany(),
    ]);

    const payload = {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        properties: properties.map(serializeProperty),
        occupants,
        leases: leases.map(serializeLease),
        leaseOccupants,
        payments: payments.map(serializePayment),
        receipts: receipts.map((r) => ({
          ...r,
          issuedAt: r.issuedAt.toISOString(),
          createdAt: r.createdAt.toISOString(),
        })),
        receiptSequence,
        expenses: expenses.map(serializeExpense),
        ipcIndices: ipcIndices.map((r) => ({
          id: r.id,
          period: r.period,
          variationPercent: r.variationPercent.toString(),
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        })),
      },
    };

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="sgi-backup-${payload.exportedAt.slice(0, 10)}.json"`,
    );
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

const importSchema = z.object({
  version: z.number().int().positive(),
  data: z.object({
    properties: z.array(z.record(z.unknown())).optional(),
    occupants: z.array(z.record(z.unknown())).optional(),
    leases: z.array(z.record(z.unknown())).optional(),
    leaseOccupants: z.array(z.record(z.unknown())).optional(),
    payments: z.array(z.record(z.unknown())).optional(),
    receipts: z.array(z.record(z.unknown())).optional(),
    receiptSequence: z.array(z.record(z.unknown())).optional(),
    expenses: z.array(z.record(z.unknown())).optional(),
    ipcIndices: z.array(z.record(z.unknown())).optional(),
  }),
});

backupRouter.post("/import", requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    if (parsed.data.version !== BACKUP_VERSION) {
      return res.status(400).json({ error: "Unsupported backup version" });
    }

    const d = parsed.data.data;

    await prisma.$transaction(async (tx) => {
      await tx.receipt.deleteMany();
      await tx.payment.deleteMany();
      await tx.expense.deleteMany();
      await tx.document.deleteMany();
      await tx.leaseOccupant.deleteMany();
      await tx.lease.deleteMany();
      await tx.occupant.deleteMany();
      await tx.property.deleteMany();
      await tx.ipcIndex.deleteMany();
      await tx.receiptSequence.deleteMany();

      if (d.properties?.length) {
        for (const raw of d.properties) {
          const p = raw as Record<string, unknown>;
          await tx.property.create({
            data: {
              id: String(p.id),
              name: String(p.name),
              type: p.type as never,
              address: String(p.address),
              locality: String(p.locality),
              province: String(p.province),
              status: (p.status as never) ?? undefined,
              notes: (p.notes as string | null | undefined) ?? null,
              deletedAt: p.deletedAt ? new Date(String(p.deletedAt)) : null,
              createdAt: p.createdAt ? new Date(String(p.createdAt)) : undefined,
              updatedAt: p.updatedAt ? new Date(String(p.updatedAt)) : undefined,
            },
          });
        }
      }

      if (d.occupants?.length) {
        for (const raw of d.occupants) {
          const o = raw as Record<string, unknown>;
          await tx.occupant.create({
            data: {
              id: String(o.id),
              fullName: String(o.fullName),
              documentId: (o.documentId as string | null | undefined) ?? null,
              phone: (o.phone as string | null | undefined) ?? null,
              email: (o.email as string | null | undefined) ?? null,
              notes: (o.notes as string | null | undefined) ?? null,
              createdAt: o.createdAt ? new Date(String(o.createdAt)) : undefined,
              updatedAt: o.updatedAt ? new Date(String(o.updatedAt)) : undefined,
            },
          });
        }
      }

      if (d.leases?.length) {
        for (const raw of d.leases) {
          const l = raw as Record<string, unknown>;
          await tx.lease.create({
            data: {
              id: String(l.id),
              propertyId: String(l.propertyId),
              kind: l.kind as never,
              startDate: new Date(String(l.startDate)),
              endDate: l.endDate ? new Date(String(l.endDate)) : null,
              monthlyAmount: new Prisma.Decimal(String(l.monthlyAmount ?? 0)),
              paymentDueDay: Number(l.paymentDueDay ?? 10),
              status: (l.status as never) ?? undefined,
              notes: (l.notes as string | null | undefined) ?? null,
              adjustmentFrequencyMonths:
                l.adjustmentFrequencyMonths != null
                  ? Number(l.adjustmentFrequencyMonths)
                  : null,
              nextAdjustmentDate: l.nextAdjustmentDate
                ? new Date(String(l.nextAdjustmentDate))
                : null,
              createdAt: l.createdAt ? new Date(String(l.createdAt)) : undefined,
              updatedAt: l.updatedAt ? new Date(String(l.updatedAt)) : undefined,
            },
          });
        }
      }

      if (d.leaseOccupants?.length) {
        for (const raw of d.leaseOccupants) {
          const lo = raw as Record<string, unknown>;
          await tx.leaseOccupant.create({
            data: {
              leaseId: String(lo.leaseId),
              occupantId: String(lo.occupantId),
            },
          });
        }
      }

      if (d.payments?.length) {
        for (const raw of d.payments) {
          const p = raw as Record<string, unknown>;
          await tx.payment.create({
            data: {
              id: String(p.id),
              leaseId: String(p.leaseId),
              propertyId: String(p.propertyId),
              period: String(p.period),
              paidAt: new Date(String(p.paidAt)),
              baseAmount: new Prisma.Decimal(String(p.baseAmount)),
              penaltyAmount: new Prisma.Decimal(String(p.penaltyAmount ?? 0)),
              method: (p.method as string | null | undefined) ?? null,
              notes: (p.notes as string | null | undefined) ?? null,
              createdById: null,
              createdAt: p.createdAt ? new Date(String(p.createdAt)) : undefined,
            },
          });
        }
      }

      if (d.receipts?.length) {
        for (const raw of d.receipts) {
          const r = raw as Record<string, unknown>;
          await tx.receipt.create({
            data: {
              id: String(r.id),
              number: String(r.number),
              paymentId: String(r.paymentId),
              issuedAt: r.issuedAt ? new Date(String(r.issuedAt)) : undefined,
              issuedById: null,
              createdAt: r.createdAt ? new Date(String(r.createdAt)) : undefined,
            },
          });
        }
      }

      if (d.receiptSequence?.length) {
        for (const raw of d.receiptSequence) {
          const s = raw as Record<string, unknown>;
          await tx.receiptSequence.create({
            data: {
              id: Number(s.id ?? 1),
              next: Number(s.next ?? 1),
            },
          });
        }
      } else {
        await tx.receiptSequence.create({ data: { id: 1, next: 1 } });
      }

      if (d.expenses?.length) {
        for (const raw of d.expenses) {
          const e = raw as Record<string, unknown>;
          await tx.expense.create({
            data: {
              id: String(e.id),
              propertyId: String(e.propertyId),
              spentAt: new Date(String(e.spentAt)),
              category: String(e.category),
              amount: new Prisma.Decimal(String(e.amount)),
              notes: (e.notes as string | null | undefined) ?? null,
              createdById: null,
              createdAt: e.createdAt ? new Date(String(e.createdAt)) : undefined,
            },
          });
        }
      }

      if (d.ipcIndices?.length) {
        for (const raw of d.ipcIndices) {
          const i = raw as Record<string, unknown>;
          await tx.ipcIndex.create({
            data: {
              id: String(i.id),
              period: String(i.period),
              variationPercent: new Prisma.Decimal(String(i.variationPercent)),
              createdAt: i.createdAt ? new Date(String(i.createdAt)) : undefined,
              updatedAt: i.updatedAt ? new Date(String(i.updatedAt)) : undefined,
            },
          });
        }
      }
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

function serializeProperty(p: {
  id: string;
  name: string;
  type: string;
  address: string;
  locality: string;
  province: string;
  status: string;
  notes: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    address: p.address,
    locality: p.locality,
    province: p.province,
    status: p.status,
    notes: p.notes,
    deletedAt: p.deletedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function serializeLease(l: {
  id: string;
  propertyId: string;
  kind: string;
  startDate: Date;
  endDate: Date | null;
  monthlyAmount: Prisma.Decimal;
  paymentDueDay: number;
  status: string;
  notes: string | null;
  adjustmentFrequencyMonths: number | null;
  nextAdjustmentDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...l,
    monthlyAmount: l.monthlyAmount.toString(),
    startDate: l.startDate.toISOString(),
    endDate: l.endDate?.toISOString() ?? null,
    nextAdjustmentDate: l.nextAdjustmentDate?.toISOString() ?? null,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

function serializePayment(p: {
  id: string;
  leaseId: string;
  propertyId: string;
  period: string;
  paidAt: Date;
  baseAmount: Prisma.Decimal;
  penaltyAmount: Prisma.Decimal;
  method: string | null;
  notes: string | null;
  createdAt: Date;
}) {
  return {
    id: p.id,
    leaseId: p.leaseId,
    propertyId: p.propertyId,
    period: p.period,
    paidAt: p.paidAt.toISOString(),
    baseAmount: p.baseAmount.toString(),
    penaltyAmount: p.penaltyAmount.toString(),
    method: p.method,
    notes: p.notes,
    createdAt: p.createdAt.toISOString(),
  };
}

function serializeExpense(e: {
  id: string;
  propertyId: string;
  spentAt: Date;
  category: string;
  amount: Prisma.Decimal;
  notes: string | null;
  createdAt: Date;
}) {
  return {
    id: e.id,
    propertyId: e.propertyId,
    spentAt: e.spentAt.toISOString(),
    category: e.category,
    amount: e.amount.toString(),
    notes: e.notes,
    createdAt: e.createdAt.toISOString(),
  };
}

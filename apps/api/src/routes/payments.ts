import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { issueReceiptForPayment } from "../lib/receipts.js";

const periodSchema = z.string().regex(/^\d{4}-\d{2}$/);

const createPaymentSchema = z.object({
  leaseId: z.string().min(1),
  period: periodSchema,
  paidAt: z.coerce.date(),
  baseAmount: z.coerce.number().nonnegative(),
  penaltyAmount: z.coerce.number().nonnegative().optional(),
  method: z.string().optional(),
  notes: z.string().optional(),
  emitReceipt: z.boolean().optional(),
});

const patchPaymentSchema = createPaymentSchema
  .omit({ leaseId: true })
  .partial()
  .extend({ leaseId: z.string().min(1).optional() });

const listQuerySchema = z.object({
  propertyId: z.string().min(1).optional(),
  leaseId: z.string().min(1).optional(),
});

function serializePayment<T extends { baseAmount: Prisma.Decimal; penaltyAmount: Prisma.Decimal }>(
  payment: T
) {
  return {
    ...payment,
    baseAmount: payment.baseAmount.toString(),
    penaltyAmount: payment.penaltyAmount.toString(),
  };
}

export const paymentsRouter = Router();

paymentsRouter.use(requireAuth);

paymentsRouter.get("/", async (req, res, next) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const { propertyId, leaseId } = parsed.data;

    const payments = await prisma.payment.findMany({
      where: {
        ...(propertyId ? { propertyId } : {}),
        ...(leaseId ? { leaseId } : {}),
      },
      orderBy: { paidAt: "desc" },
    });
    res.json(payments.map(serializePayment));
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const lease = await prisma.lease.findUnique({
      where: { id: parsed.data.leaseId },
    });
    if (!lease) {
      return res.status(404).json({ error: "Not found" });
    }

    const duplicate = await prisma.payment.findUnique({
      where: {
        leaseId_period: {
          leaseId: parsed.data.leaseId,
          period: parsed.data.period,
        },
      },
    });
    if (duplicate) {
      return res.status(409).json({ error: "Conflict" });
    }

    const { penaltyAmount, emitReceipt, ...rest } = parsed.data;
    const payment = await prisma.payment.create({
      data: {
        ...rest,
        propertyId: lease.propertyId,
        createdById: req.user!.id,
        ...(penaltyAmount !== undefined ? { penaltyAmount } : {}),
      },
      include: { receipt: true },
    });

    let receipt = payment.receipt;
    if (emitReceipt) {
      const issued = await issueReceiptForPayment(payment.id, req.user!.id);
      if ("receipt" in issued && issued.receipt) {
        receipt = issued.receipt;
      }
    }

    res.status(201).json({
      ...serializePayment(payment),
      receipt: receipt
        ? {
            id: receipt.id,
            number: receipt.number,
            issuedAt: receipt.issuedAt.toISOString(),
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = patchPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    if (Object.keys(parsed.data).length === 0) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const existing = await prisma.payment.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    const leaseId = parsed.data.leaseId ?? existing.leaseId;
    const period = parsed.data.period ?? existing.period;
    if (leaseId !== existing.leaseId || period !== existing.period) {
      const conflict = await prisma.payment.findUnique({
        where: { leaseId_period: { leaseId, period } },
      });
      if (conflict && conflict.id !== existing.id) {
        return res.status(409).json({ error: "Conflict" });
      }
    }

    let propertyId = existing.propertyId;
    if (parsed.data.leaseId !== undefined && parsed.data.leaseId !== existing.leaseId) {
      const lease = await prisma.lease.findUnique({
        where: { id: parsed.data.leaseId },
      });
      if (!lease) {
        return res.status(404).json({ error: "Not found" });
      }
      propertyId = lease.propertyId;
    }

    const { baseAmount, penaltyAmount, leaseId: _leaseId, ...data } = parsed.data;
    const payment = await prisma.payment.update({
      where: { id: req.params.id },
      data: {
        ...data,
        ...(parsed.data.leaseId !== undefined ? { leaseId: parsed.data.leaseId, propertyId } : {}),
        ...(parsed.data.period !== undefined ? { period: parsed.data.period } : {}),
        ...(baseAmount !== undefined ? { baseAmount } : {}),
        ...(penaltyAmount !== undefined ? { penaltyAmount } : {}),
      },
    });
    res.json(serializePayment(payment));
  } catch (err) {
    next(err);
  }
});

paymentsRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.payment.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    await prisma.payment.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
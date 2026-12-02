import { Router } from "express";
import { z } from "zod";
import { LeaseKind, LeaseStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const createLeaseSchema = z.object({
  propertyId: z.string().min(1),
  kind: z.nativeEnum(LeaseKind),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional().nullable(),
  monthlyAmount: z.coerce.number().nonnegative().optional(),
  paymentDueDay: z.number().int().min(1).max(31).optional(),
  status: z.nativeEnum(LeaseStatus).optional(),
  notes: z.string().optional(),
  adjustmentFrequencyMonths: z.number().int().positive().optional().nullable(),
  nextAdjustmentDate: z.coerce.date().optional().nullable(),
});

const patchLeaseSchema = createLeaseSchema
  .omit({ propertyId: true })
  .partial()
  .extend({
    propertyId: z.string().min(1).optional(),
  });

const listQuerySchema = z.object({
  propertyId: z.string().min(1),
});

const occupantBodySchema = z.object({
  fullName: z.string().min(1),
  documentId: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
});

function serializeLease<T extends { monthlyAmount: Prisma.Decimal }>(lease: T) {
  return {
    ...lease,
    monthlyAmount: lease.monthlyAmount.toString(),
  };
}

async function hasActiveLease(propertyId: string, excludeLeaseId?: string) {
  const existing = await prisma.lease.findFirst({
    where: {
      propertyId,
      status: LeaseStatus.ACTIVE,
      ...(excludeLeaseId ? { NOT: { id: excludeLeaseId } } : {}),
    },
  });
  return existing !== null;
}

export const leasesRouter = Router();

leasesRouter.use(requireAuth);

leasesRouter.get("/", async (req, res, next) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const leases = await prisma.lease.findMany({
      where: { propertyId: parsed.data.propertyId },
      orderBy: { startDate: "desc" },
      include: {
        occupants: {
          include: { occupant: true },
        },
      },
    });
    res.json(leases.map(serializeLease));
  } catch (err) {
    next(err);
  }
});

leasesRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createLeaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const property = await prisma.property.findFirst({
      where: { id: parsed.data.propertyId, deletedAt: null },
    });
    if (!property) {
      return res.status(404).json({ error: "Not found" });
    }

    const status = parsed.data.status ?? LeaseStatus.ACTIVE;
    if (status === LeaseStatus.ACTIVE && (await hasActiveLease(parsed.data.propertyId))) {
      return res.status(409).json({ error: "Conflict" });
    }

    const { monthlyAmount, status: bodyStatus, ...rest } = parsed.data;
    const lease = await prisma.lease.create({
      data: {
        ...rest,
        status,
        ...(monthlyAmount !== undefined
          ? { monthlyAmount }
          : {}),
      },
    });
    res.status(201).json(serializeLease(lease));
  } catch (err) {
    next(err);
  }
});

leasesRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = patchLeaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    if (Object.keys(parsed.data).length === 0) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const existing = await prisma.lease.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    const nextStatus = parsed.data.status ?? existing.status;
    if (nextStatus === LeaseStatus.ACTIVE) {
      const propertyId = parsed.data.propertyId ?? existing.propertyId;
      if (await hasActiveLease(propertyId, existing.id)) {
        return res.status(409).json({ error: "Conflict" });
      }
    }

    if (parsed.data.propertyId !== undefined) {
      const property = await prisma.property.findFirst({
        where: { id: parsed.data.propertyId, deletedAt: null },
      });
      if (!property) {
        return res.status(404).json({ error: "Not found" });
      }
    }

    const { monthlyAmount, ...data } = parsed.data;
    const lease = await prisma.lease.update({
      where: { id: req.params.id },
      data: {
        ...data,
        ...(monthlyAmount !== undefined ? { monthlyAmount } : {}),
      },
    });
    res.json(serializeLease(lease));
  } catch (err) {
    next(err);
  }
});

leasesRouter.post("/:id/occupants", async (req, res, next) => {
  try {
    const parsed = occupantBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const lease = await prisma.lease.findUnique({
      where: { id: req.params.id },
    });
    if (!lease) {
      return res.status(404).json({ error: "Not found" });
    }

    const result = await prisma.$transaction(async (tx) => {
      const occupant = await tx.occupant.create({ data: parsed.data });
      const leaseOccupant = await tx.leaseOccupant.create({
        data: { leaseId: lease.id, occupantId: occupant.id },
      });
      return { occupant, leaseOccupant };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});
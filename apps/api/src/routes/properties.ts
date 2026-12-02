import { Router } from "express";
import { z } from "zod";
import { PropertyStatus, PropertyType, Role } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const propertyBodySchema = z.object({
  name: z.string().min(1),
  type: z.nativeEnum(PropertyType),
  address: z.string().min(1),
  locality: z.string().min(1),
  province: z.string().min(1),
  status: z.nativeEnum(PropertyStatus).optional(),
  notes: z.string().optional(),
});

const patchPropertySchema = propertyBodySchema.partial();

const recentTake = 10;

export const propertiesRouter = Router();

propertiesRouter.use(requireAuth);

propertiesRouter.get("/", async (_req, res, next) => {
  try {
    const properties = await prisma.property.findMany({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
    });
    res.json(properties);
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post("/", async (req, res, next) => {
  try {
    const parsed = propertyBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const { status, ...data } = parsed.data;
    const property = await prisma.property.create({
      data: {
        ...data,
        ...(status !== undefined ? { status } : {}),
      },
    });
    res.status(201).json(property);
  } catch (err) {
    next(err);
  }
});

propertiesRouter.get("/:id", async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: {
        leases: { orderBy: { createdAt: "desc" }, take: recentTake },
        payments: { orderBy: { createdAt: "desc" }, take: recentTake },
        expenses: { orderBy: { createdAt: "desc" }, take: recentTake },
        documents: { orderBy: { createdAt: "desc" }, take: recentTake },
      },
    });
    if (!property) {
      return res.status(404).json({ error: "Not found" });
    }
    res.json(property);
  } catch (err) {
    next(err);
  }
});

propertiesRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = patchPropertySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    if (Object.keys(parsed.data).length === 0) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const existing = await prisma.property.findFirst({
      where: { id: req.params.id, deletedAt: null },
    });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    const property = await prisma.property.update({
      where: { id: req.params.id },
      data: parsed.data,
    });
    res.json(property);
  } catch (err) {
    next(err);
  }
});

propertiesRouter.delete(
  "/:id",
  requireRole(Role.ADMIN),
  async (req, res, next) => {
    try {
      const existing = await prisma.property.findFirst({
        where: { id: req.params.id, deletedAt: null },
      });
      if (!existing) {
        return res.status(404).json({ error: "Not found" });
      }
      const property = await prisma.property.update({
        where: { id: req.params.id },
        data: { deletedAt: new Date() },
      });
      res.json(property);
    } catch (err) {
      next(err);
    }
  }
);
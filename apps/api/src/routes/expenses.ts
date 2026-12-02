import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const createExpenseSchema = z.object({
  propertyId: z.string().min(1),
  spentAt: z.coerce.date(),
  category: z.string().min(1),
  amount: z.coerce.number().nonnegative(),
  notes: z.string().optional(),
});

const patchExpenseSchema = createExpenseSchema.partial();

const listQuerySchema = z.object({
  propertyId: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
});

function serializeExpense<T extends { amount: Prisma.Decimal }>(expense: T) {
  return {
    ...expense,
    amount: expense.amount.toString(),
  };
}

export const expensesRouter = Router();

expensesRouter.use(requireAuth);

expensesRouter.get("/", async (req, res, next) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const { propertyId, category } = parsed.data;
    const expenses = await prisma.expense.findMany({
      where: {
        ...(propertyId ? { propertyId } : {}),
        ...(category
          ? { category: { contains: category } }
          : {}),
      },
      orderBy: { spentAt: "desc" },
    });
    res.json(expenses.map(serializeExpense));
  } catch (err) {
    next(err);
  }
});

expensesRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const property = await prisma.property.findFirst({
      where: { id: parsed.data.propertyId, deletedAt: null },
    });
    if (!property) {
      return res.status(404).json({ error: "Not found" });
    }

    const expense = await prisma.expense.create({
      data: {
        ...parsed.data,
        createdById: req.user!.id,
      },
    });
    res.status(201).json(serializeExpense(expense));
  } catch (err) {
    next(err);
  }
});

expensesRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = patchExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    if (Object.keys(parsed.data).length === 0) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const existing = await prisma.expense.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    if (parsed.data.propertyId !== undefined) {
      const property = await prisma.property.findFirst({
        where: { id: parsed.data.propertyId, deletedAt: null },
      });
      if (!property) {
        return res.status(404).json({ error: "Not found" });
      }
    }

    const { amount, ...data } = parsed.data;
    const expense = await prisma.expense.update({
      where: { id: req.params.id },
      data: {
        ...data,
        ...(amount !== undefined ? { amount } : {}),
      },
    });
    res.json(serializeExpense(expense));
  } catch (err) {
    next(err);
  }
});

expensesRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await prisma.expense.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    await prisma.expense.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
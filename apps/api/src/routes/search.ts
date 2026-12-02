import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const querySchema = z.object({
  q: z.string().min(1),
});

const searchLimit = 20;

export const searchRouter = Router();

searchRouter.use(requireAuth);

searchRouter.get("/", async (req, res, next) => {
  try {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const term = parsed.data.q;

    const [properties, occupants] = await Promise.all([
      prisma.property.findMany({
        where: {
          deletedAt: null,
          OR: [
            { name: { contains: term } },
            { address: { contains: term } },
            { locality: { contains: term } },
          ],
        },
        take: searchLimit,
        orderBy: { name: "asc" },
      }),
      prisma.occupant.findMany({
        where: {
          OR: [
            { fullName: { contains: term } },
            { documentId: { contains: term } },
          ],
        },
        take: searchLimit,
        orderBy: { fullName: "asc" },
      }),
    ]);

    res.json({ properties, occupants });
  } catch (err) {
    next(err);
  }
});
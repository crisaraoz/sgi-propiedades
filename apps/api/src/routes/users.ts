import { Router } from "express";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const createUserSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(6),
  name: z.string().min(1),
  role: z.nativeEnum(Role),
  email: z.string().email().optional().nullable(),
});

const patchUserSchema = z.object({
  username: z.string().min(1).optional(),
  password: z.string().min(6).optional(),
  name: z.string().min(1).optional(),
  role: z.nativeEnum(Role).optional(),
  email: z.string().email().optional().nullable(),
  active: z.boolean().optional(),
});

function serializeUser(user: {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  name: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    name: user.name,
    active: user.active,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function wouldRemoveLastActiveAdmin(
  userId: string,
  nextRole: Role,
  nextActive: boolean
): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== Role.ADMIN || !user.active) {
    return false;
  }
  const stillActiveAdmin = nextRole === Role.ADMIN && nextActive;
  if (stillActiveAdmin) {
    return false;
  }
  const otherActiveAdmins = await prisma.user.count({
    where: { role: Role.ADMIN, active: true, id: { not: userId } },
  });
  return otherActiveAdmins === 0;
}

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole(Role.ADMIN));

usersRouter.get("/", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { username: "asc" } });
    res.json(users.map(serializeUser));
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const { password, email, ...rest } = parsed.data;
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        ...rest,
        passwordHash,
        email: email ?? null,
      },
    });
    res.status(201).json(serializeUser(user));
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return res.status(409).json({ error: "Conflict" });
    }
    next(err);
  }
});

usersRouter.patch("/:id", async (req, res, next) => {
  try {
    const parsed = patchUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const { id } = req.params;
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    const { password, ...fields } = parsed.data;
    const nextActive = fields.active ?? existing.active;
    const nextRole = fields.role ?? existing.role;

    if (await wouldRemoveLastActiveAdmin(id, nextRole, nextActive)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const data: Parameters<typeof prisma.user.update>[0]["data"] = {
      ...fields,
    };
    if (password !== undefined) {
      data.passwordHash = await hashPassword(password);
    }

    const user = await prisma.user.update({ where: { id }, data });
    res.json(serializeUser(user));
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return res.status(409).json({ error: "Conflict" });
    }
    next(err);
  }
});
import bcrypt from "bcryptjs";
import type { Express } from "express";
import request from "supertest";
import { Role } from "@prisma/client";
import { prisma } from "../src/lib/prisma";

export async function loginAs(
  app: Express,
  username: string,
  password: string
) {
  const res = await request(app).post("/auth/login").send({ username, password });
  return res.body.token as string;
}

export async function ensureOperatorUser() {
  const passwordHash = await bcrypt.hash("operator123", 10);
  return prisma.user.upsert({
    where: { username: "operator" },
    update: { passwordHash, active: true, role: Role.OPERATOR },
    create: {
      username: "operator",
      name: "Operador Test",
      role: Role.OPERATOR,
      passwordHash,
    },
  });
}
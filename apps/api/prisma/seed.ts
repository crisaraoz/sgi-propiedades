// Usuario inicial: admin / admin123 — cambiar en producción
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_IPC: { period: string; variationPercent: number }[] = [
  { period: "2026-05", variationPercent: 1.5 },
  { period: "2026-06", variationPercent: 1.6 },
  { period: "2026-07", variationPercent: 1.5 },
  { period: "2026-08", variationPercent: 1.4 },
  { period: "2026-09", variationPercent: 1.5 },
  { period: "2026-10", variationPercent: 1.4 },
  { period: "2026-11", variationPercent: 1.5 },
  { period: "2026-12", variationPercent: 1.4 },
];

async function main() {
  const passwordHash = await bcrypt.hash("admin123", 10);
  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      name: "Administrador",
      role: Role.ADMIN,
      passwordHash,
    },
  });

  for (const row of DEMO_IPC) {
    await prisma.ipcIndex.upsert({
      where: { period: row.period },
      create: row,
      update: { variationPercent: row.variationPercent },
    });
  }
}

main().finally(() => prisma.$disconnect());
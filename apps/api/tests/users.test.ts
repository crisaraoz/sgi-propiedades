import bcrypt from "bcryptjs";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { ensureOperatorUser, loginAs } from "./helpers";

const app = createApp();

function userShape(body: Record<string, unknown>) {
  expect(body).not.toHaveProperty("passwordHash");
}

describe("users", () => {
  it("returns 403 for operator on GET /users", async () => {
    await ensureOperatorUser();
    const token = await loginAs(app, "operator", "operator123");
    const res = await request(app)
      .get("/users")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("allows admin to create OPERATOR with hashed password", async () => {
    const adminToken = await loginAs(app, "admin", "admin123");
    const username = `op-${Date.now()}`;
    const res = await request(app)
      .post("/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        username,
        password: "newop123",
        name: "Operador Nuevo",
        role: "OPERATOR",
      });
    expect(res.status).toBe(201);
    userShape(res.body);
    expect(res.body.username).toBe(username);
    expect(res.body.role).toBe("OPERATOR");

    const stored = await prisma.user.findUnique({ where: { username } });
    expect(stored?.passwordHash).toBeTruthy();
    const ok = await bcrypt.compare("newop123", stored!.passwordHash);
    expect(ok).toBe(true);

    const login = await request(app)
      .post("/auth/login")
      .send({ username, password: "newop123" });
    expect(login.status).toBe(200);
  });

  it("lists users for admin", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const res = await request(app)
      .get("/users")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    for (const row of res.body) {
      userShape(row);
    }
  });

  it("forbids deactivating the last admin", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const me = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`);
    const adminCount = await prisma.user.count({
      where: { role: "ADMIN", active: true },
    });
    if (adminCount !== 1) {
      await prisma.user.updateMany({
        where: { role: "ADMIN", id: { not: me.body.id } },
        data: { active: false },
      });
    }
    const res = await request(app)
      .patch(`/users/${me.body.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ active: false });
    expect(res.status).toBe(403);
  });
});
import request from "supertest";
import { createApp } from "../src/app";
import { loginAs, ensureOperatorUser } from "./helpers";

const app = createApp();

describe("properties", () => {
  it("requires auth for list", async () => {
    const res = await request(app).get("/properties");
    expect(res.status).toBe(401);
  });

  it("creates property as admin", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const res = await request(app)
      .post("/properties")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Capilla Test",
        type: "TEMPLE",
        address: "Calle 123",
        locality: "Rosario",
        province: "Santa Fe",
        notes: "Nota",
      });
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTruthy();
    expect(res.body.name).toBe("Capilla Test");
    expect(res.body.type).toBe("TEMPLE");
    expect(res.body.status).toBe("ACTIVE");
  });

  it("lists properties excluding soft-deleted", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const created = await request(app)
      .post("/properties")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "List Visible",
        type: "RENTAL",
        address: "Av 1",
        locality: "CABA",
        province: "Buenos Aires",
      });
    const toDelete = await request(app)
      .post("/properties")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "List Hidden",
        type: "OTHER",
        address: "Av 2",
        locality: "CABA",
        province: "Buenos Aires",
      });
    await request(app)
      .delete(`/properties/${toDelete.body.id}`)
      .set("Authorization", `Bearer ${token}`);

    const res = await request(app)
      .get("/properties")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const ids = res.body.map((p: { id: string }) => p.id);
    expect(ids).toContain(created.body.id);
    expect(ids).not.toContain(toDelete.body.id);
  });

  it("forbids soft-delete for operator", async () => {
    await ensureOperatorUser();
    const adminToken = await loginAs(app, "admin", "admin123");
    const operatorToken = await loginAs(app, "operator", "operator123");
    const created = await request(app)
      .post("/properties")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "No Operator Delete",
        type: "PASTORAL_HOUSE",
        address: "Calle 9",
        locality: "Mendoza",
        province: "Mendoza",
      });
    const res = await request(app)
      .delete(`/properties/${created.body.id}`)
      .set("Authorization", `Bearer ${operatorToken}`);
    expect(res.status).toBe(403);
  });

  it("gets property by id with related collections", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const created = await request(app)
      .post("/properties")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Detail Prop",
        type: "RENTAL",
        address: "Calle 10",
        locality: "La Plata",
        province: "Buenos Aires",
      });
    const res = await request(app)
      .get(`/properties/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(Array.isArray(res.body.leases)).toBe(true);
    expect(Array.isArray(res.body.payments)).toBe(true);
    expect(Array.isArray(res.body.expenses)).toBe(true);
    expect(Array.isArray(res.body.documents)).toBe(true);
  });
});
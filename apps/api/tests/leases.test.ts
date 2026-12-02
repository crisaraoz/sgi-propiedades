import request from "supertest";
import { createApp } from "../src/app";
import { loginAs } from "./helpers";

const app = createApp();

async function createProperty(token: string) {
  const res = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Lease Property",
      type: "RENTAL",
      address: "Calle 1",
      locality: "Rosario",
      province: "Santa Fe",
    });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function createLease(
  token: string,
  propertyId: string,
  overrides: Record<string, unknown> = {}
) {
  return request(app)
    .post("/leases")
    .set("Authorization", `Bearer ${token}`)
    .send({
      propertyId,
      kind: "RENTAL",
      startDate: "2026-01-01",
      monthlyAmount: 100000,
      ...overrides,
    });
}

describe("leases", () => {
  it("requires auth", async () => {
    const res = await request(app).get("/leases?propertyId=x");
    expect(res.status).toBe(401);
  });

  it("rejects second ACTIVE lease on same property with 409", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);

    const first = await createLease(token, propertyId);
    expect(first.status).toBe(201);

    const second = await createLease(token, propertyId);
    expect(second.status).toBe(409);
    expect(second.body.error).toBe("Conflict");
  });

  it("lists leases by propertyId", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);
    await createLease(token, propertyId);

    const res = await request(app)
      .get(`/leases?propertyId=${propertyId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].propertyId).toBe(propertyId);
  });

  it("patches a lease", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);
    const created = await createLease(token, propertyId);

    const res = await request(app)
      .patch(`/leases/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ monthlyAmount: 150000, notes: "Actualizado" });
    expect(res.status).toBe(200);
    expect(res.body.monthlyAmount).toBe("150000");
    expect(res.body.notes).toBe("Actualizado");
  });

  it("attaches occupant to lease", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);
    const created = await createLease(token, propertyId);

    const res = await request(app)
      .post(`/leases/${created.body.id}/occupants`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        fullName: "Juan Pérez",
        documentId: "30111222",
        phone: "3415551234",
        email: "juan@example.com",
      });
    expect(res.status).toBe(201);
    expect(res.body.occupant.fullName).toBe("Juan Pérez");
    expect(res.body.occupant.documentId).toBe("30111222");
    expect(res.body.leaseOccupant.leaseId).toBe(created.body.id);
  });
});
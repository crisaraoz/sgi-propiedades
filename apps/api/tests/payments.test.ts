import request from "supertest";
import { createApp } from "../src/app";
import { loginAs } from "./helpers";

const app = createApp();

async function createProperty(token: string) {
  const res = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Payment Property",
      type: "RENTAL",
      address: "Calle 1",
      locality: "Rosario",
      province: "Santa Fe",
    });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function createLease(token: string, propertyId: string) {
  const res = await request(app)
    .post("/leases")
    .set("Authorization", `Bearer ${token}`)
    .send({
      propertyId,
      kind: "RENTAL",
      startDate: "2026-01-01",
      monthlyAmount: 100000,
    });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

function createPaymentBody(leaseId: string, period = "2026-01") {
  return {
    leaseId,
    period,
    paidAt: "2026-01-15",
    baseAmount: 100000,
  };
}

describe("payments", () => {
  it("requires auth", async () => {
    const res = await request(app).get("/payments?propertyId=x");
    expect(res.status).toBe(401);
  });

  it("rejects duplicate leaseId+period with 409", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);
    const leaseId = await createLease(token, propertyId);

    const first = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${token}`)
      .send(createPaymentBody(leaseId));
    expect(first.status).toBe(201);

    const second = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${token}`)
      .send(createPaymentBody(leaseId));
    expect(second.status).toBe(409);
    expect(second.body.error).toBe("Conflict");
  });
});
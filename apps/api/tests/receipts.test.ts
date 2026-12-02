import request from "supertest";
import { createApp } from "../src/app";
import { loginAs } from "./helpers";

const app = createApp();

async function createProperty(token: string) {
  const res = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Receipt Property",
      type: "RENTAL",
      address: "Calle Recibo 1",
      locality: "Morón",
      province: "Buenos Aires",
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
      monthlyAmount: 500000,
    });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

describe("receipts reconciliation", () => {
  it("requires auth", async () => {
    const res = await request(app).get("/receipts/reconciliation");
    expect(res.status).toBe(401);
  });

  it("registers payment with emitReceipt and reconciles", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);
    const leaseId = await createLease(token, propertyId);

    const before = await request(app)
      .get("/receipts/reconciliation?monthsBack=12")
      .set("Authorization", `Bearer ${token}`);
    expect(before.status).toBe(200);
    expect(before.body.summary).toMatchObject({
      reconciled: expect.any(Number),
      pendingReceipt: expect.any(Number),
      unpaid: expect.any(Number),
    });

    const unpaid = (before.body.rows as Array<{ leaseId: string; period: string; status: string }>).find(
      (r) => r.leaseId === leaseId && r.status === "UNPAID",
    );
    expect(unpaid).toBeTruthy();

    const pay = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${token}`)
      .send({
        leaseId,
        period: unpaid!.period,
        paidAt: "2026-12-02",
        baseAmount: 500000,
        emitReceipt: true,
      });
    expect(pay.status).toBe(201);
    expect(pay.body.receipt?.number).toMatch(/^REC-\d{7}$/);

    const after = await request(app)
      .get("/receipts/reconciliation?monthsBack=12")
      .set("Authorization", `Bearer ${token}`);
    expect(after.status).toBe(200);
    const row = (after.body.rows as Array<{ leaseId: string; period: string; status: string; receiptNumber: string | null }>).find(
      (r) => r.leaseId === leaseId && r.period === unpaid!.period,
    );
    expect(row?.status).toBe("RECONCILED");
    expect(row?.receiptNumber).toBe(pay.body.receipt.number);

    const receipt = await request(app)
      .get(`/receipts/${pay.body.receipt.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.number).toBe(pay.body.receipt.number);
    expect(receipt.body.property.id).toBe(propertyId);
  });

  it("emits receipt for existing payment without receipt", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createProperty(token);
    const leaseId = await createLease(token, propertyId);

    const pay = await request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${token}`)
      .send({
        leaseId,
        period: "2026-11",
        paidAt: "2026-11-10",
        baseAmount: 500000,
        emitReceipt: false,
      });
    expect(pay.status).toBe(201);
    expect(pay.body.receipt).toBeNull();

    const issued = await request(app)
      .post("/receipts")
      .set("Authorization", `Bearer ${token}`)
      .send({ paymentId: pay.body.id });
    expect(issued.status).toBe(201);
    expect(issued.body.number).toMatch(/^REC-\d{7}$/);

    const again = await request(app)
      .post("/receipts")
      .set("Authorization", `Bearer ${token}`)
      .send({ paymentId: pay.body.id });
    expect(again.status).toBe(409);
  });
});

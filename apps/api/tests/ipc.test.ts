import request from "supertest";
import { createApp } from "../src/app";
import { accumulateIpcPercent, applyIncrease } from "../src/lib/ipc";
import { loginAs } from "./helpers";

const app = createApp();

describe("ipc math", () => {
  it("compounds monthly variations", () => {
    const map = new Map([
      ["2026-09", 1.5],
      ["2026-10", 1.4],
      ["2026-11", 1.5],
    ]);
    const { percent } = accumulateIpcPercent(map, "2026-11", 3);
    expect(percent).toBeCloseTo(4.46, 1);
    expect(applyIncrease(1120000, percent)).toBeCloseTo(1169952, 0);
  });
});

describe("ipc api", () => {
  it("upserts index and lists increases", async () => {
    const token = await loginAs(app, "admin", "admin123");

    const put = await request(app)
      .put("/ipc/indices")
      .set("Authorization", `Bearer ${token}`)
      .send({ period: "2026-11", variationPercent: 1.5 });
    expect(put.status).toBe(200);

    const property = await request(app)
      .post("/properties")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "IPC Prop",
        type: "RENTAL",
        address: "Calle IPC 1",
        locality: "CABA",
        province: "CABA",
      });
    expect(property.status).toBe(201);

    const lease = await request(app)
      .post("/leases")
      .set("Authorization", `Bearer ${token}`)
      .send({
        propertyId: property.body.id,
        kind: "RENTAL",
        startDate: "2026-01-01",
        monthlyAmount: 840000,
        adjustmentFrequencyMonths: 3,
        nextAdjustmentDate: "2026-12-15",
      });
    expect(lease.status).toBe(201);

    for (const [period, variationPercent] of [
      ["2026-09", 1.5],
      ["2026-10", 1.4],
      ["2026-11", 1.5],
    ] as const) {
      await request(app)
        .put("/ipc/indices")
        .set("Authorization", `Bearer ${token}`)
        .send({ period, variationPercent });
    }

    const list = await request(app)
      .get("/ipc/increases?endPeriod=2026-11")
      .set("Authorization", `Bearer ${token}`);
    expect(list.status).toBe(200);
    const row = (list.body.rows as Array<{ leaseId: string; suggestedPercent: number }>).find(
      (r) => r.leaseId === lease.body.id,
    );
    expect(row).toBeTruthy();
    expect(row!.suggestedPercent).toBeCloseTo(4.46, 1);

    const apply = await request(app)
      .post(`/ipc/increases/${lease.body.id}/apply`)
      .set("Authorization", `Bearer ${token}`)
      .send({ percent: 5.93, endPeriod: "2026-11" });
    expect(apply.status).toBe(200);
    expect(Number(apply.body.monthlyAmount)).toBeCloseTo(889812, 0);

    const exported = await request(app)
      .get("/backup/export")
      .set("Authorization", `Bearer ${token}`);
    expect(exported.status).toBe(200);
    expect(exported.body.version).toBe(1);
    expect(exported.body.data.ipcIndices.length).toBeGreaterThan(0);
  });
});

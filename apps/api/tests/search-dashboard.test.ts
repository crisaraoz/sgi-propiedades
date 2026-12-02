import { randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../src/app";
import { loginAs } from "./helpers";

const app = createApp();
const MONTH = "2026-01";

async function seedDashboardFixture(
  token: string,
  searchMarker = `UniqueSearchMarker-${Date.now()}-${randomUUID()}`
) {
  const propActive = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Dash Active Rental",
      type: "RENTAL",
      address: "Calle Dashboard 100",
      locality: "Rosario",
      province: "Santa Fe",
    });
  expect(propActive.status).toBe(201);

  const propSearchOnly = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: searchMarker,
      type: "TEMPLE",
      address: "Av Siempre Viva",
      locality: "Springfield",
      province: "Santa Fe",
    });
  expect(propSearchOnly.status).toBe(201);

  const propDeleted = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: `${searchMarker} Deleted`,
      type: "OTHER",
      address: "Av Hidden",
      locality: "Nowhere",
      province: "Santa Fe",
    });
  expect(propDeleted.status).toBe(201);
  await request(app)
    .delete(`/properties/${propDeleted.body.id}`)
    .set("Authorization", `Bearer ${token}`);

  const leasePaid = await request(app)
    .post("/leases")
    .set("Authorization", `Bearer ${token}`)
    .send({
      propertyId: propActive.body.id,
      kind: "RENTAL",
      startDate: "2026-01-01",
      monthlyAmount: 150000,
      endDate: "2027-02-15",
    });
  expect(leasePaid.status).toBe(201);

  const leasePending = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Dash Pending Property",
      type: "RENTAL",
      address: "Calle 2",
      locality: "Rosario",
      province: "Santa Fe",
    });
  const leaseUnpaid = await request(app)
    .post("/leases")
    .set("Authorization", `Bearer ${token}`)
    .send({
      propertyId: leasePending.body.id,
      kind: "RENTAL",
      startDate: "2026-01-01",
      monthlyAmount: 80000,
    });
  expect(leaseUnpaid.status).toBe(201);

  await request(app)
    .post(`/leases/${leasePaid.body.id}/occupants`)
    .set("Authorization", `Bearer ${token}`)
    .send({ fullName: "Juan Docsearch", documentId: "DOC-SEARCH-99" });

  await request(app)
    .post("/payments")
    .set("Authorization", `Bearer ${token}`)
    .send({
      leaseId: leasePaid.body.id,
      period: MONTH,
      paidAt: "2026-01-10",
      baseAmount: 150000,
      penaltyAmount: 5000,
    });

  await request(app)
    .post("/expenses")
    .set("Authorization", `Bearer ${token}`)
    .send({
      propertyId: propActive.body.id,
      spentAt: "2026-01-05",
      category: "Mantenimiento",
      amount: 12000,
    });

  return {
    propSearchOnlyId: propSearchOnly.body.id as string,
    leaseUnpaidId: leaseUnpaid.body.id as string,
  };
}

describe("search", () => {
  it("requires auth", async () => {
    const res = await request(app).get("/search?q=test");
    expect(res.status).toBe(401);
  });

  it("finds properties and occupants, excludes soft-deleted", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const searchMarker = `UniqueSearchMarker-${Date.now()}-${randomUUID()}`;
    await seedDashboardFixture(token, searchMarker);

    const propRes = await request(app)
      .get(`/search?q=${encodeURIComponent(searchMarker)}`)
      .set("Authorization", `Bearer ${token}`);
    expect(propRes.status).toBe(200);
    const matches = propRes.body.properties.filter(
      (p: { name: string }) => p.name === searchMarker
    );
    expect(matches).toHaveLength(1);
    const deletedMatches = propRes.body.properties.filter((p: { name: string }) =>
      p.name.includes("Deleted")
    );
    expect(deletedMatches).toHaveLength(0);

    const occRes = await request(app)
      .get("/search?q=DOC-SEARCH")
      .set("Authorization", `Bearer ${token}`);
    expect(occRes.status).toBe(200);
    expect(occRes.body.occupants.length).toBeGreaterThanOrEqual(1);
    expect(occRes.body.occupants[0].documentId).toContain("DOC-SEARCH");
  });

  it("rejects missing q", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const res = await request(app)
      .get("/search")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(400);
  });
});

describe("dashboard", () => {
  it("requires auth", async () => {
    const res = await request(app).get(`/dashboard?month=${MONTH}`);
    expect(res.status).toBe(401);
  });

  it("returns KPIs for month with fixture data", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const { leaseUnpaidId } = await seedDashboardFixture(token);

    const res = await request(app)
      .get(`/dashboard?month=${MONTH}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.month).toBe(MONTH);
    expect(res.body.activeProperties).toBeGreaterThanOrEqual(2);
    expect(Number(res.body.expectedIncome)).toBeGreaterThanOrEqual(230000);
    expect(Number(res.body.collected)).toBeGreaterThanOrEqual(155000);
    const pendingIds = res.body.pending.map((p: { leaseId: string }) => p.leaseId);
    expect(pendingIds).toContain(leaseUnpaidId);
    expect(res.body.upcomingLeaseEnds.length).toBeGreaterThanOrEqual(1);
    expect(res.body.recentExpenses.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects invalid month", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const res = await request(app)
      .get("/dashboard?month=bad")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(400);
  });
});
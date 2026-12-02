import { demoId } from "./id";
import type { DemoDb } from "./types";

const now = () => new Date().toISOString();

export function createSeedDb(): DemoDb {
  const adminId = "user_admin";
  const opId = "user_operator";

  const p1 = "prop_betania";
  const p2 = "prop_sanmartin";
  const p3 = "prop_belgrano";
  const p4 = "prop_templo";

  const o1 = "occ_sosa";
  const o2 = "occ_rios";
  const o3 = "occ_castellanos";

  const l1 = "lease_betania";
  const l2 = "lease_sanmartin";
  const l3 = "lease_belgrano";

  const pay1 = "pay_betania_11";
  const pay2 = "pay_sanmartin_11";
  const pay3 = "pay_belgrano_11";

  const created = now();

  return {
    version: 1,
    users: [
      {
        id: adminId,
        username: "admin",
        name: "Administrador Demo",
        role: "ADMIN",
        email: "admin@demo.local",
        active: true,
        password: "admin123",
      },
      {
        id: opId,
        username: "operador",
        name: "Operador Demo",
        role: "OPERATOR",
        email: null,
        active: true,
        password: "operador123",
      },
    ],
    properties: [
      {
        id: p1,
        name: 'Residencia Universitaria "Betania"',
        type: "RENTAL",
        status: "ACTIVE",
        address: "Calle Betania 120",
        locality: "San Miguel",
        province: "Buenos Aires",
        notes: null,
        deletedAt: null,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: p2,
        name: "Local Comercial Av. San Martín",
        type: "RENTAL",
        status: "ACTIVE",
        address: "Av. San Martín 1120",
        locality: "San Miguel",
        province: "Buenos Aires",
        notes: null,
        deletedAt: null,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: p3,
        name: "Departamento 3° A - Edificio Belgrano",
        type: "RENTAL",
        status: "ACTIVE",
        address: "Calle Belgrano 890",
        locality: "Morón",
        province: "Buenos Aires",
        notes: null,
        deletedAt: null,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: p4,
        name: "Templo Central",
        type: "TEMPLE",
        status: "ACTIVE",
        address: "Av. Principal 500",
        locality: "San Miguel",
        province: "Buenos Aires",
        notes: "Uso propio",
        deletedAt: null,
        createdAt: created,
        updatedAt: created,
      },
    ],
    occupants: [
      {
        id: o1,
        fullName: "Martín Alejandro Sosa",
        documentId: "32.111.222",
        phone: null,
        email: null,
        notes: null,
      },
      {
        id: o2,
        fullName: "Gustavo Ríos",
        documentId: "30-71458923-4",
        phone: null,
        email: null,
        notes: null,
      },
      {
        id: o3,
        fullName: "María Silvina Castellanos",
        documentId: "29.876.543",
        phone: null,
        email: null,
        notes: null,
      },
    ],
    leases: [
      {
        id: l1,
        propertyId: p1,
        kind: "RENTAL",
        startDate: "2026-01-15T00:00:00.000Z",
        endDate: "2027-01-14T00:00:00.000Z",
        monthlyAmount: "840000",
        paymentDueDay: 10,
        status: "ACTIVE",
        notes: null,
        adjustmentFrequencyMonths: 4,
        nextAdjustmentDate: "2026-12-15T00:00:00.000Z",
      },
      {
        id: l2,
        propertyId: p2,
        kind: "RENTAL",
        startDate: "2025-12-05T00:00:00.000Z",
        endDate: null,
        monthlyAmount: "1120000",
        paymentDueDay: 10,
        status: "ACTIVE",
        notes: null,
        adjustmentFrequencyMonths: 3,
        nextAdjustmentDate: "2026-12-05T00:00:00.000Z",
      },
      {
        id: l3,
        propertyId: p3,
        kind: "RENTAL",
        startDate: "2026-01-01T00:00:00.000Z",
        endDate: "2026-12-31T00:00:00.000Z",
        monthlyAmount: "590000",
        paymentDueDay: 10,
        status: "ACTIVE",
        notes: null,
        adjustmentFrequencyMonths: 6,
        nextAdjustmentDate: "2027-01-01T00:00:00.000Z",
      },
    ],
    leaseOccupants: [
      { leaseId: l1, occupantId: o1 },
      { leaseId: l2, occupantId: o2 },
      { leaseId: l3, occupantId: o3 },
    ],
    payments: [
      {
        id: pay1,
        leaseId: l1,
        propertyId: p1,
        period: "2026-11",
        paidAt: "2026-11-09T00:00:00.000Z",
        baseAmount: "840000",
        penaltyAmount: "0",
        method: "Transferencia Bancaria",
        notes: null,
      },
      {
        id: pay2,
        leaseId: l2,
        propertyId: p2,
        period: "2026-11",
        paidAt: "2026-11-14T00:00:00.000Z",
        baseAmount: "1120000",
        penaltyAmount: "35840",
        method: "Transferencia Bancaria",
        notes: null,
      },
      {
        id: pay3,
        leaseId: l3,
        propertyId: p3,
        period: "2026-11",
        paidAt: "2026-11-09T00:00:00.000Z",
        baseAmount: "590000",
        penaltyAmount: "0",
        method: "Efectivo en Tesorería",
        notes: null,
      },
    ],
    receipts: [
      {
        id: "rec_1",
        number: "REC-0001042",
        paymentId: pay1,
        issuedAt: "2026-11-09T12:00:00.000Z",
        issuedById: adminId,
      },
      {
        id: "rec_2",
        number: "REC-0001043",
        paymentId: pay2,
        issuedAt: "2026-11-14T12:00:00.000Z",
        issuedById: adminId,
      },
      {
        id: "rec_3",
        number: "REC-0001046",
        paymentId: pay3,
        issuedAt: "2026-11-09T12:00:00.000Z",
        issuedById: adminId,
      },
    ],
    receiptNext: 1047,
    expenses: [
      {
        id: demoId("exp"),
        propertyId: p4,
        spentAt: "2026-11-20T00:00:00.000Z",
        category: "Mantenimiento",
        amount: "85000",
        notes: "Reparación eléctrica",
      },
    ],
    documents: [],
    ipcIndices: [
      { id: "ipc_05", period: "2026-05", variationPercent: "1.5", updatedAt: created },
      { id: "ipc_06", period: "2026-06", variationPercent: "1.6", updatedAt: created },
      { id: "ipc_07", period: "2026-07", variationPercent: "1.5", updatedAt: created },
      { id: "ipc_08", period: "2026-08", variationPercent: "1.4", updatedAt: created },
      { id: "ipc_09", period: "2026-09", variationPercent: "1.5", updatedAt: created },
      { id: "ipc_10", period: "2026-10", variationPercent: "1.4", updatedAt: created },
      { id: "ipc_11", period: "2026-11", variationPercent: "1.5", updatedAt: created },
      { id: "ipc_12", period: "2026-12", variationPercent: "1.4", updatedAt: created },
    ],
  };
}

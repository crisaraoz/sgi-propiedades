import { Router } from "express";
import { LeaseKind, LeaseStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { issueReceiptForPayment } from "../lib/receipts.js";

function periodKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function addMonths(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return periodKey(dt);
}

function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  while (cur <= to) {
    out.push(cur);
    cur = addMonths(cur, 1);
    if (out.length > 36) break;
  }
  return out;
}

export const receiptsRouter = Router();
receiptsRouter.use(requireAuth);

receiptsRouter.get("/reconciliation", async (req, res, next) => {
  try {
    const monthsBack = Math.min(
      12,
      Math.max(1, Number(req.query.monthsBack ?? 6) || 6),
    );
    const now = new Date();
    const endPeriod = periodKey(now);
    const startPeriod = addMonths(endPeriod, -(monthsBack - 1));

    const leases = await prisma.lease.findMany({
      where: {
        status: LeaseStatus.ACTIVE,
        kind: LeaseKind.RENTAL,
        property: { deletedAt: null },
      },
      include: {
        property: true,
        occupants: { include: { occupant: true } },
        payments: {
          where: {
            period: { gte: startPeriod, lte: endPeriod },
          },
          include: { receipt: true },
        },
      },
    });

    type Row = {
      leaseId: string;
      propertyId: string;
      propertyName: string;
      address: string;
      tenantName: string;
      period: string;
      accrued: string;
      collected: string;
      paymentId: string | null;
      receiptId: string | null;
      receiptNumber: string | null;
      method: string | null;
      paidAt: string | null;
      status: "RECONCILED" | "PENDING_RECEIPT" | "UNPAID";
    };

    const rows: Row[] = [];

    for (const lease of leases) {
      const leaseStart = periodKey(lease.startDate);
      const from = leaseStart > startPeriod ? leaseStart : startPeriod;
      const periods = monthsBetween(from, endPeriod);
      const payByPeriod = new Map(
        lease.payments.map((p) => [p.period, p] as const),
      );
      const tenantName =
        lease.occupants
          .map((o) => o.occupant.fullName)
          .filter(Boolean)
          .join(", ") || "Sin ocupante";

      for (const period of periods) {
        const payment = payByPeriod.get(period);
        const accrued = lease.monthlyAmount.toString();
        if (!payment) {
          rows.push({
            leaseId: lease.id,
            propertyId: lease.propertyId,
            propertyName: lease.property.name,
            address: `${lease.property.address}, ${lease.property.locality}`,
            tenantName,
            period,
            accrued,
            collected: "0",
            paymentId: null,
            receiptId: null,
            receiptNumber: null,
            method: null,
            paidAt: null,
            status: "UNPAID",
          });
          continue;
        }
        const collected = (
          Number(payment.baseAmount) + Number(payment.penaltyAmount)
        ).toString();
        const hasReceipt = Boolean(payment.receipt);
        rows.push({
          leaseId: lease.id,
          propertyId: lease.propertyId,
          propertyName: lease.property.name,
          address: `${lease.property.address}, ${lease.property.locality}`,
          tenantName,
          period,
          accrued,
          collected,
          paymentId: payment.id,
          receiptId: payment.receipt?.id ?? null,
          receiptNumber: payment.receipt?.number ?? null,
          method: payment.method,
          paidAt: payment.paidAt.toISOString(),
          status: hasReceipt ? "RECONCILED" : "PENDING_RECEIPT",
        });
      }
    }

    rows.sort((a, b) => {
      if (a.period !== b.period) return b.period.localeCompare(a.period);
      return a.propertyName.localeCompare(b.propertyName, "es");
    });

    const summary = {
      reconciled: rows.filter((r) => r.status === "RECONCILED").length,
      pendingReceipt: rows.filter((r) => r.status === "PENDING_RECEIPT").length,
      unpaid: rows.filter((r) => r.status === "UNPAID").length,
    };

    res.json({ summary, rows, range: { from: startPeriod, to: endPeriod } });
  } catch (err) {
    next(err);
  }
});

receiptsRouter.post("/", async (req, res, next) => {
  try {
    const parsed = z
      .object({ paymentId: z.string().min(1) })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const result = await issueReceiptForPayment(
      parsed.data.paymentId,
      req.user!.id,
    );
    if ("error" in result && result.error === "not_found") {
      return res.status(404).json({ error: "Not found" });
    }
    if ("error" in result && result.error === "exists") {
      return res.status(409).json({ error: "Conflict", receipt: result.receipt });
    }
    res.status(201).json(result.receipt);
  } catch (err) {
    next(err);
  }
});

receiptsRouter.get("/:id", async (req, res, next) => {
  try {
    const receipt = await prisma.receipt.findUnique({
      where: { id: req.params.id },
      include: {
        payment: {
          include: {
            property: true,
            lease: {
              include: {
                occupants: { include: { occupant: true } },
              },
            },
          },
        },
        issuedBy: { select: { id: true, name: true, username: true } },
      },
    });
    if (!receipt) {
      return res.status(404).json({ error: "Not found" });
    }

    const { payment } = receipt;
    const tenants = payment.lease.occupants.map((o) => ({
      fullName: o.occupant.fullName,
      documentId: o.occupant.documentId,
    }));

    res.json({
      id: receipt.id,
      number: receipt.number,
      issuedAt: receipt.issuedAt.toISOString(),
      issuedBy: receipt.issuedBy,
      payment: {
        id: payment.id,
        period: payment.period,
        paidAt: payment.paidAt.toISOString(),
        baseAmount: payment.baseAmount.toString(),
        penaltyAmount: payment.penaltyAmount.toString(),
        method: payment.method,
        total: (
          Number(payment.baseAmount) + Number(payment.penaltyAmount)
        ).toString(),
      },
      property: {
        id: payment.property.id,
        name: payment.property.name,
        address: payment.property.address,
        locality: payment.property.locality,
        province: payment.property.province,
      },
      tenants,
    });
  } catch (err) {
    next(err);
  }
});

import { demoId } from "./id";
import {
  accumulateIpcPercent,
  addMonthsToDate,
  applyIncrease,
  periodKey,
} from "./ipcMath";
import { loadDb, resetDemoDb, saveDb, updateDb } from "./store";
import type {
  DemoDb,
  DemoLease,
  DemoPayment,
  DemoProperty,
  DemoUser,
} from "./types";

export type DemoResult = {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
};

function json(status: number, body: unknown): DemoResult {
  return { status, body };
}

function publicUser(u: DemoUser) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    email: u.email,
    active: u.active,
  };
}

function leaseWithOccupants(db: DemoDb, lease: DemoLease) {
  const links = db.leaseOccupants.filter((x) => x.leaseId === lease.id);
  const occupants = links
    .map((link) => {
      const occupant = db.occupants.find((o) => o.id === link.occupantId);
      return occupant ? { occupant } : null;
    })
    .filter(Boolean);
  return { ...lease, occupants };
}

function activeProperties(db: DemoDb) {
  return db.properties.filter((p) => !p.deletedAt);
}

function parseBody(init?: RequestInit): unknown {
  if (!init?.body) return undefined;
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function match(
  pathname: string,
  pattern: string,
): Record<string, string> | null {
  const pp = pattern.split("/").filter(Boolean);
  const ap = pathname.split("/").filter(Boolean);
  if (pp.length !== ap.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i].startsWith(":")) params[pp[i].slice(1)] = decodeURIComponent(ap[i]);
    else if (pp[i] !== ap[i]) return null;
  }
  return params;
}

function nextReceiptNumber(db: DemoDb): string {
  const n = db.receiptNext;
  db.receiptNext += 1;
  return `REC-${String(n).padStart(7, "0")}`;
}

function issueReceipt(db: DemoDb, paymentId: string, userId: string | null) {
  const existing = db.receipts.find((r) => r.paymentId === paymentId);
  if (existing) return { error: "exists" as const, receipt: existing };
  const payment = db.payments.find((p) => p.id === paymentId);
  if (!payment) return { error: "not_found" as const };
  const receipt = {
    id: demoId("rec"),
    number: nextReceiptNumber(db),
    paymentId,
    issuedAt: new Date().toISOString(),
    issuedById: userId,
  };
  db.receipts.push(receipt);
  return { receipt };
}

function variationMap(db: DemoDb) {
  return new Map(
    db.ipcIndices.map((i) => [i.period, Number(i.variationPercent)]),
  );
}

function authUserFromToken(token: string | null): DemoUser | null {
  if (!token?.startsWith("demo:")) return null;
  const username = token.slice(5);
  const db = loadDb();
  return db.users.find((u) => u.username === username && u.active) ?? null;
}

export async function handleDemoRequest(
  pathWithQuery: string,
  init: RequestInit = {},
): Promise<DemoResult> {
  const method = (init.method ?? "GET").toUpperCase();
  const url = new URL(pathWithQuery, "http://demo.local");
  const pathname = url.pathname;
  const q = url.searchParams;
  const body = parseBody(init) as Record<string, unknown> | undefined;

  const authHeader =
    init.headers instanceof Headers
      ? init.headers.get("Authorization")
      : (init.headers as Record<string, string> | undefined)?.Authorization ??
        (init.headers as Record<string, string> | undefined)?.authorization;
  const token =
    authHeader?.replace(/^Bearer\s+/i, "") ??
    localStorage.getItem("sgi_token");
  const user = authUserFromToken(token);

  // Auth
  if (pathname === "/auth/login" && method === "POST") {
    const db = loadDb();
    const username = String(body?.username ?? "");
    const password = String(body?.password ?? "");
    const found = db.users.find(
      (u) => u.username === username && u.password === password && u.active,
    );
    if (!found) return json(401, { error: "Unauthorized" });
    return json(200, {
      token: `demo:${found.username}`,
      user: publicUser(found),
    });
  }

  if (pathname === "/auth/me" && method === "GET") {
    if (!user) return json(401, { error: "Unauthorized" });
    return json(200, publicUser(user));
  }

  if (!user && pathname !== "/auth/login") {
    return json(401, { error: "Unauthorized" });
  }

  // Properties
  if (pathname === "/properties" && method === "GET") {
    return json(200, activeProperties(loadDb()));
  }

  if (pathname === "/properties" && method === "POST") {
    const created = new Date().toISOString();
    const prop: DemoProperty = {
      id: demoId("prop"),
      name: String(body?.name ?? ""),
      type: String(body?.type ?? "OTHER"),
      status: String(body?.status ?? "ACTIVE"),
      address: String(body?.address ?? ""),
      locality: String(body?.locality ?? ""),
      province: String(body?.province ?? ""),
      notes: (body?.notes as string | null | undefined) ?? null,
      deletedAt: null,
      createdAt: created,
      updatedAt: created,
    };
    updateDb((db) => {
      db.properties.push(prop);
    });
    return json(201, prop);
  }

  {
    const m = match(pathname, "/properties/:id");
    if (m && method === "GET") {
      const p = activeProperties(loadDb()).find((x) => x.id === m.id);
      if (!p) return json(404, { error: "Not found" });
      return json(200, p);
    }
    if (m && method === "PATCH") {
      let updated: DemoProperty | null = null;
      updateDb((db) => {
        const p = db.properties.find((x) => x.id === m.id && !x.deletedAt);
        if (!p) return;
        Object.assign(p, {
          ...(body?.name !== undefined ? { name: String(body.name) } : {}),
          ...(body?.type !== undefined ? { type: String(body.type) } : {}),
          ...(body?.status !== undefined ? { status: String(body.status) } : {}),
          ...(body?.address !== undefined
            ? { address: String(body.address) }
            : {}),
          ...(body?.locality !== undefined
            ? { locality: String(body.locality) }
            : {}),
          ...(body?.province !== undefined
            ? { province: String(body.province) }
            : {}),
          ...(body?.notes !== undefined
            ? { notes: (body.notes as string | null) }
            : {}),
          updatedAt: new Date().toISOString(),
        });
        updated = { ...p };
      });
      if (!updated) return json(404, { error: "Not found" });
      return json(200, updated);
    }
    if (m && method === "DELETE") {
      let ok = false;
      updateDb((db) => {
        const p = db.properties.find((x) => x.id === m.id && !x.deletedAt);
        if (!p) return;
        p.deletedAt = new Date().toISOString();
        ok = true;
      });
      if (!ok) return json(404, { error: "Not found" });
      return { status: 204 };
    }
  }

  // Leases
  if (pathname === "/leases" && method === "GET") {
    const propertyId = q.get("propertyId");
    if (!propertyId) return json(400, { error: "Invalid request" });
    const db = loadDb();
    const leases = db.leases
      .filter((l) => l.propertyId === propertyId)
      .map((l) => leaseWithOccupants(db, l));
    return json(200, leases);
  }

  if (pathname === "/leases" && method === "POST") {
    const propertyId = String(body?.propertyId ?? "");
    const db = loadDb();
    if (!activeProperties(db).some((p) => p.id === propertyId)) {
      return json(404, { error: "Not found" });
    }
    if (
      (body?.status ?? "ACTIVE") === "ACTIVE" &&
      db.leases.some(
        (l) => l.propertyId === propertyId && l.status === "ACTIVE",
      )
    ) {
      return json(409, { error: "Conflict" });
    }
    const lease: DemoLease = {
      id: demoId("lease"),
      propertyId,
      kind: String(body?.kind ?? "RENTAL"),
      startDate: new Date(String(body?.startDate)).toISOString(),
      endDate: body?.endDate
        ? new Date(String(body.endDate)).toISOString()
        : null,
      monthlyAmount: String(body?.monthlyAmount ?? 0),
      paymentDueDay: Number(body?.paymentDueDay ?? 10),
      status: String(body?.status ?? "ACTIVE"),
      notes: (body?.notes as string | null | undefined) ?? null,
      adjustmentFrequencyMonths:
        body?.adjustmentFrequencyMonths != null
          ? Number(body.adjustmentFrequencyMonths)
          : null,
      nextAdjustmentDate: body?.nextAdjustmentDate
        ? new Date(String(body.nextAdjustmentDate)).toISOString()
        : null,
    };
    updateDb((d) => {
      d.leases.push(lease);
    });
    return json(201, leaseWithOccupants(loadDb(), lease));
  }

  {
    const m = match(pathname, "/leases/:id/occupants");
    if (m && method === "POST") {
      let result: unknown = null;
      let status = 201;
      updateDb((db) => {
        const lease = db.leases.find((l) => l.id === m.id);
        if (!lease) {
          status = 404;
          result = { error: "Not found" };
          return;
        }
        const occupant = {
          id: demoId("occ"),
          fullName: String(body?.fullName ?? ""),
          documentId: (body?.documentId as string | null | undefined) ?? null,
          phone: (body?.phone as string | null | undefined) ?? null,
          email: (body?.email as string | null | undefined) ?? null,
          notes: null,
        };
        db.occupants.push(occupant);
        db.leaseOccupants.push({ leaseId: lease.id, occupantId: occupant.id });
        result = occupant;
      });
      return json(status, result);
    }
  }

  // Payments
  if (pathname === "/payments" && method === "GET") {
    const db = loadDb();
    let list = [...db.payments];
    const propertyId = q.get("propertyId");
    const leaseId = q.get("leaseId");
    if (propertyId) list = list.filter((p) => p.propertyId === propertyId);
    if (leaseId) list = list.filter((p) => p.leaseId === leaseId);
    return json(200, list);
  }

  if (pathname === "/payments" && method === "POST") {
    const leaseId = String(body?.leaseId ?? "");
    const period = String(body?.period ?? "");
    let result: unknown = null;
    let status = 201;
    updateDb((db) => {
      const lease = db.leases.find((l) => l.id === leaseId);
      if (!lease) {
        status = 404;
        result = { error: "Not found" };
        return;
      }
      if (db.payments.some((p) => p.leaseId === leaseId && p.period === period)) {
        status = 409;
        result = { error: "Conflict" };
        return;
      }
      const payment: DemoPayment = {
        id: demoId("pay"),
        leaseId,
        propertyId: lease.propertyId,
        period,
        paidAt: new Date(String(body?.paidAt)).toISOString(),
        baseAmount: String(body?.baseAmount ?? 0),
        penaltyAmount: String(body?.penaltyAmount ?? 0),
        method: (body?.method as string | null | undefined) ?? null,
        notes: (body?.notes as string | null | undefined) ?? null,
      };
      db.payments.push(payment);
      let receipt = null;
      if (body?.emitReceipt) {
        const issued = issueReceipt(db, payment.id, user?.id ?? null);
        if ("receipt" in issued) receipt = issued.receipt;
      }
      result = { ...payment, receipt };
    });
    return json(status, result);
  }

  // Expenses
  if (pathname === "/expenses" && method === "GET") {
    const db = loadDb();
    let list = [...db.expenses];
    const propertyId = q.get("propertyId");
    if (propertyId) list = list.filter((e) => e.propertyId === propertyId);
    return json(200, list);
  }

  if (pathname === "/expenses" && method === "POST") {
    const expense = {
      id: demoId("exp"),
      propertyId: String(body?.propertyId ?? ""),
      spentAt: new Date(String(body?.spentAt)).toISOString(),
      category: String(body?.category ?? ""),
      amount: String(body?.amount ?? 0),
      notes: (body?.notes as string | null | undefined) ?? null,
    };
    updateDb((db) => {
      db.expenses.push(expense);
    });
    return json(201, expense);
  }

  // Documents
  if (pathname === "/documents" && method === "GET") {
    const propertyId = q.get("propertyId");
    const db = loadDb();
    return json(
      200,
      db.documents.filter((d) =>
        propertyId ? d.propertyId === propertyId : true,
      ),
    );
  }

  if (pathname === "/documents" && method === "POST") {
    // FormData no se parsea acá; respuesta fake mínima
    const doc = {
      id: demoId("doc"),
      propertyId: "unknown",
      originalName: "documento-demo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 0,
      category: "OTHER",
      createdAt: new Date().toISOString(),
    };
    if (init.body instanceof FormData) {
      doc.propertyId = String(init.body.get("propertyId") ?? "unknown");
      const file = init.body.get("file");
      if (file instanceof File) {
        doc.originalName = file.name;
        doc.mimeType = file.type || "application/octet-stream";
        doc.sizeBytes = file.size;
      }
      const cat = init.body.get("category");
      if (typeof cat === "string" && cat) doc.category = cat;
    }
    updateDb((db) => {
      db.documents.push(doc);
    });
    return json(201, doc);
  }

  {
    const m = match(pathname, "/documents/:id");
    if (m && method === "DELETE") {
      updateDb((db) => {
        db.documents = db.documents.filter((d) => d.id !== m.id);
      });
      return { status: 204 };
    }
    const fileMatch = match(pathname, "/documents/:id/file");
    if (fileMatch && method === "GET") {
      return json(404, { error: "Not available in demo mode" });
    }
  }

  // Search
  if (pathname === "/search" && method === "GET") {
    const term = (q.get("q") ?? "").trim().toLowerCase();
    const db = loadDb();
    if (!term) return json(200, { properties: [], occupants: [] });
    const properties = activeProperties(db)
      .filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.address.toLowerCase().includes(term) ||
          p.locality.toLowerCase().includes(term),
      )
      .slice(0, 10);
    const occupants = db.occupants
      .filter(
        (o) =>
          o.fullName.toLowerCase().includes(term) ||
          (o.documentId ?? "").toLowerCase().includes(term),
      )
      .map((o) => {
        const link = db.leaseOccupants.find((lo) => lo.occupantId === o.id);
        return {
          id: o.id,
          fullName: o.fullName,
          documentId: o.documentId ?? "",
          leaseId: link?.leaseId ?? "",
        };
      })
      .slice(0, 10);
    return json(
      200,
      {
        properties: properties.map((p) => ({
          id: p.id,
          name: p.name,
          address: p.address,
          locality: p.locality,
        })),
        occupants,
      },
    );
  }

  // Dashboard
  if (pathname === "/dashboard" && method === "GET") {
    const month = q.get("month") ?? periodKey(new Date());
    const db = loadDb();
    const props = activeProperties(db);
    const activeRentals = db.leases.filter(
      (l) =>
        l.status === "ACTIVE" &&
        l.kind === "RENTAL" &&
        props.some((p) => p.id === l.propertyId),
    );
    const expectedIncome = activeRentals.reduce(
      (s, l) => s + Number(l.monthlyAmount),
      0,
    );
    const monthPayments = db.payments.filter((p) => p.period === month);
    const collected = monthPayments.reduce(
      (s, p) => s + Number(p.baseAmount) + Number(p.penaltyAmount),
      0,
    );
    const paidLeaseIds = new Set(monthPayments.map((p) => p.leaseId));
    const pending = activeRentals
      .filter((l) => !paidLeaseIds.has(l.id))
      .map((l) => ({
        leaseId: l.id,
        propertyId: l.propertyId,
        propertyName:
          props.find((p) => p.id === l.propertyId)?.name ?? "Propiedad",
        monthlyAmount: l.monthlyAmount,
        period: month,
      }));
    const upcomingLeaseEnds = activeRentals
      .filter((l) => l.endDate)
      .map((l) => ({
        leaseId: l.id,
        propertyId: l.propertyId,
        propertyName:
          props.find((p) => p.id === l.propertyId)?.name ?? "Propiedad",
        endDate: l.endDate!,
        monthlyAmount: l.monthlyAmount,
      }));
    const recentExpenses = [...db.expenses]
      .sort((a, b) => b.spentAt.localeCompare(a.spentAt))
      .slice(0, 5);
    return json(200, {
      month,
      activeProperties: props.length,
      expectedIncome: String(expectedIncome),
      collected: String(collected),
      pending,
      upcomingLeaseEnds,
      recentExpenses,
    });
  }

  // Users
  if (pathname === "/users" && method === "GET") {
    if (user?.role !== "ADMIN") return json(403, { error: "Forbidden" });
    return json(
      200,
      loadDb().users.map((u) => publicUser(u)),
    );
  }

  if (pathname === "/users" && method === "POST") {
    if (user?.role !== "ADMIN") return json(403, { error: "Forbidden" });
    const created = {
      id: demoId("user"),
      username: String(body?.username ?? ""),
      name: String(body?.name ?? ""),
      role: (body?.role as "ADMIN" | "OPERATOR") ?? "OPERATOR",
      email: (body?.email as string | null | undefined) ?? null,
      active: true,
      password: String(body?.password ?? "changeme"),
    };
    updateDb((db) => {
      db.users.push(created);
    });
    return json(201, publicUser(created));
  }

  {
    const m = match(pathname, "/users/:id");
    if (m && method === "PATCH") {
      if (user?.role !== "ADMIN") return json(403, { error: "Forbidden" });
      let updated: ReturnType<typeof publicUser> | null = null;
      updateDb((db) => {
        const u = db.users.find((x) => x.id === m.id);
        if (!u) return;
        if (body?.name !== undefined) u.name = String(body.name);
        if (body?.email !== undefined)
          u.email = body.email as string | null;
        if (body?.role !== undefined)
          u.role = body.role as "ADMIN" | "OPERATOR";
        if (body?.active !== undefined) u.active = Boolean(body.active);
        if (body?.password) u.password = String(body.password);
        updated = publicUser(u);
      });
      if (!updated) return json(404, { error: "Not found" });
      return json(200, updated);
    }
  }

  // Receipts
  if (pathname === "/receipts/reconciliation" && method === "GET") {
    const monthsBack = Math.min(12, Math.max(1, Number(q.get("monthsBack") ?? 6)));
    const endPeriod = periodKey(new Date());
    const [ey, em] = endPeriod.split("-").map(Number);
    const start = new Date(ey, em - monthsBack, 1);
    const startPeriod = periodKey(start);
    const db = loadDb();
    const props = activeProperties(db);
    const rows: unknown[] = [];

    for (const lease of db.leases.filter(
      (l) =>
        l.status === "ACTIVE" &&
        l.kind === "RENTAL" &&
        props.some((p) => p.id === l.propertyId),
    )) {
      const prop = props.find((p) => p.id === lease.propertyId)!;
      const tenantName =
        db.leaseOccupants
          .filter((lo) => lo.leaseId === lease.id)
          .map(
            (lo) =>
              db.occupants.find((o) => o.id === lo.occupantId)?.fullName ?? "",
          )
          .filter(Boolean)
          .join(", ") || "Sin ocupante";

      let cur = startPeriod > periodKey(new Date(lease.startDate))
        ? startPeriod
        : periodKey(new Date(lease.startDate));
      while (cur <= endPeriod) {
        const payment = db.payments.find(
          (p) => p.leaseId === lease.id && p.period === cur,
        );
        if (!payment) {
          rows.push({
            leaseId: lease.id,
            propertyId: lease.propertyId,
            propertyName: prop.name,
            address: `${prop.address}, ${prop.locality}`,
            tenantName,
            period: cur,
            accrued: lease.monthlyAmount,
            collected: "0",
            paymentId: null,
            receiptId: null,
            receiptNumber: null,
            method: null,
            paidAt: null,
            status: "UNPAID",
          });
        } else {
          const receipt = db.receipts.find((r) => r.paymentId === payment.id);
          const collected = String(
            Number(payment.baseAmount) + Number(payment.penaltyAmount),
          );
          rows.push({
            leaseId: lease.id,
            propertyId: lease.propertyId,
            propertyName: prop.name,
            address: `${prop.address}, ${prop.locality}`,
            tenantName,
            period: cur,
            accrued: lease.monthlyAmount,
            collected,
            paymentId: payment.id,
            receiptId: receipt?.id ?? null,
            receiptNumber: receipt?.number ?? null,
            method: payment.method,
            paidAt: payment.paidAt,
            status: receipt ? "RECONCILED" : "PENDING_RECEIPT",
          });
        }
        const [y, m] = cur.split("-").map(Number);
        cur = periodKey(new Date(y, m, 1));
        if (rows.length > 500) break;
      }
    }

    const typed = rows as Array<{ status: string }>;
    return json(200, {
      summary: {
        reconciled: typed.filter((r) => r.status === "RECONCILED").length,
        pendingReceipt: typed.filter((r) => r.status === "PENDING_RECEIPT")
          .length,
        unpaid: typed.filter((r) => r.status === "UNPAID").length,
      },
      rows,
      range: { from: startPeriod, to: endPeriod },
    });
  }

  if (pathname === "/receipts" && method === "POST") {
    let result: unknown = null;
    let status = 201;
    updateDb((db) => {
      const issued = issueReceipt(
        db,
        String(body?.paymentId ?? ""),
        user?.id ?? null,
      );
      if ("error" in issued && issued.error === "not_found") {
        status = 404;
        result = { error: "Not found" };
        return;
      }
      if ("error" in issued && issued.error === "exists") {
        status = 409;
        result = { error: "Conflict", receipt: issued.receipt };
        return;
      }
      result = "receipt" in issued ? issued.receipt : null;
    });
    return json(status, result);
  }

  {
    const m = match(pathname, "/receipts/:id");
    if (m && method === "GET") {
      const db = loadDb();
      const receipt = db.receipts.find((r) => r.id === m.id);
      if (!receipt) return json(404, { error: "Not found" });
      const payment = db.payments.find((p) => p.id === receipt.paymentId);
      if (!payment) return json(404, { error: "Not found" });
      const property = db.properties.find((p) => p.id === payment.propertyId);
      const lease = db.leases.find((l) => l.id === payment.leaseId);
      const tenants =
        lease == null
          ? []
          : db.leaseOccupants
              .filter((lo) => lo.leaseId === lease.id)
              .map((lo) => db.occupants.find((o) => o.id === lo.occupantId))
              .filter(Boolean)
              .map((o) => ({
                fullName: o!.fullName,
                documentId: o!.documentId,
              }));
      return json(200, {
        id: receipt.id,
        number: receipt.number,
        issuedAt: receipt.issuedAt,
        payment: {
          id: payment.id,
          period: payment.period,
          paidAt: payment.paidAt,
          baseAmount: payment.baseAmount,
          penaltyAmount: payment.penaltyAmount,
          method: payment.method,
          total: String(
            Number(payment.baseAmount) + Number(payment.penaltyAmount),
          ),
        },
        property: property
          ? {
              id: property.id,
              name: property.name,
              address: property.address,
              locality: property.locality,
              province: property.province,
            }
          : null,
        tenants,
      });
    }
  }

  // IPC
  if (pathname === "/ipc/indices" && method === "GET") {
    const list = [...loadDb().ipcIndices].sort((a, b) =>
      b.period.localeCompare(a.period),
    );
    return json(200, list);
  }

  if (pathname === "/ipc/indices" && method === "PUT") {
    const period = String(body?.period ?? "");
    const variationPercent = String(body?.variationPercent ?? "");
    let row = null as DemoDb["ipcIndices"][number] | null;
    updateDb((db) => {
      const existing = db.ipcIndices.find((i) => i.period === period);
      if (existing) {
        existing.variationPercent = variationPercent;
        existing.updatedAt = new Date().toISOString();
        row = existing;
      } else {
        row = {
          id: demoId("ipc"),
          period,
          variationPercent,
          updatedAt: new Date().toISOString(),
        };
        db.ipcIndices.push(row);
      }
    });
    return json(200, row);
  }

  {
    const m = match(pathname, "/ipc/indices/:period");
    if (m && method === "DELETE") {
      updateDb((db) => {
        db.ipcIndices = db.ipcIndices.filter((i) => i.period !== m.period);
      });
      return { status: 204 };
    }
  }

  if (pathname === "/ipc/increases" && method === "GET") {
    const endPeriod = q.get("endPeriod") ?? periodKey(new Date());
    const db = loadDb();
    const map = variationMap(db);
    const props = activeProperties(db);
    const rows = db.leases
      .filter(
        (l) =>
          l.status === "ACTIVE" &&
          l.kind === "RENTAL" &&
          l.adjustmentFrequencyMonths &&
          l.nextAdjustmentDate &&
          props.some((p) => p.id === l.propertyId),
      )
      .map((lease) => {
        const freq = lease.adjustmentFrequencyMonths!;
        const { percent, missing } = accumulateIpcPercent(map, endPeriod, freq);
        const prop = props.find((p) => p.id === lease.propertyId)!;
        const tenantName =
          db.leaseOccupants
            .filter((lo) => lo.leaseId === lease.id)
            .map(
              (lo) =>
                db.occupants.find((o) => o.id === lo.occupantId)?.fullName ?? "",
            )
            .filter(Boolean)
            .join(", ") || "Sin ocupante";
        const current = Number(lease.monthlyAmount);
        return {
          leaseId: lease.id,
          propertyId: lease.propertyId,
          propertyName: prop.name,
          tenantName,
          frequencyMonths: freq,
          nextAdjustmentDate: lease.nextAdjustmentDate!,
          currentAmount: lease.monthlyAmount,
          suggestedPercent: percent,
          calculatedAmount: applyIncrease(current, percent).toFixed(2),
          periodsUsed: [],
          missingPeriods: missing,
        };
      });
    const sample = accumulateIpcPercent(map, endPeriod, 6);
    return json(200, {
      endPeriod,
      accumulatedSample: sample.percent,
      rows,
    });
  }

  {
    const m = match(pathname, "/ipc/increases/:leaseId/apply");
    if (m && method === "POST") {
      let result: unknown = null;
      let status = 200;
      updateDb((db) => {
        const lease = db.leases.find((l) => l.id === m.leaseId);
        if (
          !lease ||
          !lease.adjustmentFrequencyMonths ||
          !lease.nextAdjustmentDate
        ) {
          status = 404;
          result = { error: "Not found" };
          return;
        }
        const endPeriod =
          typeof body?.endPeriod === "string"
            ? body.endPeriod
            : periodKey(new Date());
        let percent =
          body?.percent !== undefined ? Number(body.percent) : undefined;
        if (percent === undefined) {
          percent = accumulateIpcPercent(
            variationMap(db),
            endPeriod,
            lease.adjustmentFrequencyMonths,
          ).percent;
        }
        const newAmount =
          body?.newAmount !== undefined
            ? Number(body.newAmount)
            : applyIncrease(Number(lease.monthlyAmount), percent);
        lease.monthlyAmount = String(newAmount);
        lease.nextAdjustmentDate = addMonthsToDate(
          new Date(lease.nextAdjustmentDate),
          lease.adjustmentFrequencyMonths,
        ).toISOString();
        result = {
          leaseId: lease.id,
          monthlyAmount: lease.monthlyAmount,
          nextAdjustmentDate: lease.nextAdjustmentDate,
          appliedPercent: percent,
        };
      });
      return json(status, result);
    }
  }

  // Backup
  if (pathname === "/backup/export" && method === "GET") {
    const db = loadDb();
    return json(200, {
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        properties: db.properties,
        occupants: db.occupants,
        leases: db.leases,
        leaseOccupants: db.leaseOccupants,
        payments: db.payments,
        receipts: db.receipts,
        receiptSequence: [{ id: 1, next: db.receiptNext }],
        expenses: db.expenses,
        ipcIndices: db.ipcIndices,
      },
    });
  }

  if (pathname === "/backup/import" && method === "POST") {
    if (user?.role !== "ADMIN") return json(403, { error: "Forbidden" });
    if (!body || body.version !== 1 || !body.data) {
      return json(400, { error: "Invalid request" });
    }
    const data = body.data as Record<string, unknown>;
    const current = loadDb();
    const next: DemoDb = {
      version: 1,
      users: current.users,
      properties: (data.properties as DemoDb["properties"]) ?? [],
      occupants: (data.occupants as DemoDb["occupants"]) ?? [],
      leases: (data.leases as DemoDb["leases"]) ?? [],
      leaseOccupants: (data.leaseOccupants as DemoDb["leaseOccupants"]) ?? [],
      payments: (data.payments as DemoDb["payments"]) ?? [],
      receipts: (data.receipts as DemoDb["receipts"]) ?? [],
      receiptNext:
        Array.isArray(data.receiptSequence) && data.receiptSequence[0]
          ? Number(
              (data.receiptSequence[0] as { next?: number }).next ??
                current.receiptNext,
            )
          : current.receiptNext,
      expenses: (data.expenses as DemoDb["expenses"]) ?? [],
      documents: [],
      ipcIndices: (data.ipcIndices as DemoDb["ipcIndices"]) ?? [],
    };
    saveDb(next);
    return json(200, { ok: true });
  }

  if (pathname === "/demo/reset" && method === "POST") {
    resetDemoDb();
    return json(200, { ok: true });
  }

  return json(404, { error: `Demo route not found: ${method} ${pathname}` });
}

export type DemoUser = {
  id: string;
  username: string;
  name: string;
  role: "ADMIN" | "OPERATOR";
  email: string | null;
  active: boolean;
  password: string;
};

export type DemoProperty = {
  id: string;
  name: string;
  type: string;
  status: string;
  address: string;
  locality: string;
  province: string;
  notes: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DemoOccupant = {
  id: string;
  fullName: string;
  documentId: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
};

export type DemoLease = {
  id: string;
  propertyId: string;
  kind: string;
  startDate: string;
  endDate: string | null;
  monthlyAmount: string;
  paymentDueDay: number;
  status: string;
  notes: string | null;
  adjustmentFrequencyMonths: number | null;
  nextAdjustmentDate: string | null;
};

export type DemoLeaseOccupant = { leaseId: string; occupantId: string };

export type DemoPayment = {
  id: string;
  leaseId: string;
  propertyId: string;
  period: string;
  paidAt: string;
  baseAmount: string;
  penaltyAmount: string;
  method: string | null;
  notes: string | null;
};

export type DemoReceipt = {
  id: string;
  number: string;
  paymentId: string;
  issuedAt: string;
  issuedById: string | null;
};

export type DemoExpense = {
  id: string;
  propertyId: string;
  spentAt: string;
  category: string;
  amount: string;
  notes: string | null;
};

export type DemoDocument = {
  id: string;
  propertyId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  createdAt: string;
};

export type DemoIpcIndex = {
  id: string;
  period: string;
  variationPercent: string;
  updatedAt: string;
};

export type DemoDb = {
  version: 1;
  users: DemoUser[];
  properties: DemoProperty[];
  occupants: DemoOccupant[];
  leases: DemoLease[];
  leaseOccupants: DemoLeaseOccupant[];
  payments: DemoPayment[];
  receipts: DemoReceipt[];
  receiptNext: number;
  expenses: DemoExpense[];
  documents: DemoDocument[];
  ipcIndices: DemoIpcIndex[];
};

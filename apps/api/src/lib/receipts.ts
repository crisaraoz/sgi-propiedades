import { prisma } from "./prisma.js";

export async function nextReceiptNumber(): Promise<string> {
  const seq = await prisma.$transaction(async (tx) => {
    const existing = await tx.receiptSequence.findUnique({ where: { id: 1 } });
    if (!existing) {
      await tx.receiptSequence.create({ data: { id: 1, next: 2 } });
      return 1;
    }
    await tx.receiptSequence.update({
      where: { id: 1 },
      data: { next: existing.next + 1 },
    });
    return existing.next;
  });
  return `REC-${String(seq).padStart(7, "0")}`;
}

export async function issueReceiptForPayment(
  paymentId: string,
  issuedById: string,
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { receipt: true },
  });
  if (!payment) return { error: "not_found" as const };
  if (payment.receipt) return { error: "exists" as const, receipt: payment.receipt };

  const number = await nextReceiptNumber();
  const receipt = await prisma.receipt.create({
    data: {
      number,
      paymentId,
      issuedById,
    },
  });
  return { receipt };
}

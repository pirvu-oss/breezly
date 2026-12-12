// All amounts are integer bani (1 leu = 100 bani). Shared by Edge Functions and the app.
export const MIN_LABOR_BANI = 2000;
export const MAX_BUDGET_BANI = 30000;
export const MAX_LEAD_MS = 5 * 24 * 3600 * 1000;
export const FEE_PERCENT = 8;

export const feeFor = (laborBani: number) => Math.round((laborBani * FEE_PERCENT) / 100);

export const holdAmount = (t: { laborBani: number; budgetBani: number }) =>
  t.laborBani + feeFor(t.laborBani) + t.budgetBani;

export const captureAmount = (t: { laborBani: number; receiptBani: number }) =>
  t.laborBani + feeFor(t.laborBani) + t.receiptBani;

const isBani = (n: number) => Number.isInteger(n) && n >= 0;

export function validateTask(t: {
  laborBani: number;
  budgetBani: number;
  categoryRequiresReceipt: boolean;
  scheduledAt: Date;
  now: Date;
}): string | null {
  if (!isBani(t.laborBani) || !isBani(t.budgetBani)) return "Suma trebuie să fie în lei și bani, fără zecimale în plus.";
  if (t.laborBani < MIN_LABOR_BANI) return "Manopera minimă este 20 lei.";
  if (!t.categoryRequiresReceipt && t.budgetBani > 0) return "Bugetul de cumpărături e doar pentru Cumpărături & Comisioane.";
  if (t.budgetBani > MAX_BUDGET_BANI) return "Bugetul de cumpărături poate fi cel mult 300 lei.";
  const lead = t.scheduledAt.getTime() - t.now.getTime();
  if (Number.isNaN(lead) || lead < 0) return "Alege o oră din viitor.";
  if (lead > MAX_LEAD_MS) return "Poți programa cel mult cu 5 zile înainte.";
  return null;
}

export function validateReceipt(receiptBani: number, budgetBani: number): string | null {
  if (!isBani(receiptBani)) return "Suma de pe bon nu este validă.";
  if (receiptBani > budgetBani) return "Suma de pe bon depășește bugetul.";
  return null;
}

/**
 * Who gets what when the admin settles a dispute. refundLaborBani: 0 = pay in full, the whole labour = full refund.
 * The client also gets back the 8% on the refunded labour; the receipt only on a full refund, and only if the
 * provider wasn't reimbursed for it yet. toProvider counts what is still to be transferred (labour + unpaid receipt).
 */
export function disputeSplit(
  t: { laborBani: number; feeBani: number; receiptBani: number; receiptPaid: boolean }, refundLaborBani: number,
) {
  const feeBack = Math.min(t.feeBani, feeFor(refundLaborBani));
  const receiptBack = refundLaborBani >= t.laborBani && !t.receiptPaid ? t.receiptBani : 0;
  const laborToProvider = t.laborBani - refundLaborBani;
  return {
    refund: refundLaborBani + feeBack + receiptBack, feeBack, receiptBack, laborToProvider,
    toProvider: laborToProvider + (t.receiptPaid ? 0 : t.receiptBani - receiptBack),
  };
}

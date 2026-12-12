import { loadTask } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import { feeFor } from "../_shared/money.ts";
import { type PayDeps, release } from "../_shared/payouts.ts";
import type { Task } from "../_shared/types.ts";

export type Outcome = "pay" | "partial" | "refund";
export type ResolveInput = { taskId: string; outcome: Outcome; refundBani?: number; note: string };

/**
 * Admin settles a dispute. The decision is saved first; money then moves through steps that are each
 * safe to repeat, so a retry after a failure finishes the saved decision and never pays twice.
 * pay: provider gets receipt + labour. partial: client gets refundBani + its 8% back, provider the rest.
 * refund: client gets labour + fee (+ receipt if the provider wasn't reimbursed yet).
 */
export async function resolveDispute(adminId: string, input: ResolveInput, d: PayDeps) {
  const me = await d.db.getProfile(adminId);
  if (!me?.is_admin) throw new HttpError(403, "Doar adminul poate rezolva reclamații.");
  let t = await loadTask(d.db, input.taskId);
  if (t.dispute_resolution && t.dispute_resolution !== input.outcome) {
    throw new HttpError(409, "Reclamația are deja altă decizie. Reîncarcă.");
  }
  if (t.status === "paid_out" || t.status === "refunded") return { status: t.status };
  if (t.status !== "disputed" || !t.charge_id) throw new HttpError(409, "Task-ul nu are o reclamație deschisă.");

  if (!t.dispute_resolution) {
    const note = input.note?.trim() ?? "";
    if (note.length < 10 || note.length > 1000) throw new HttpError(400, "Scrie motivarea deciziei (10–1000 de caractere).");
    const refund = input.outcome === "pay" ? 0 : input.outcome === "refund" ? t.labor_bani : input.refundBani;
    if (!["pay", "partial", "refund"].includes(input.outcome)) throw new HttpError(400, "Decizie necunoscută.");
    if (!Number.isInteger(refund) || refund! < 0 || (input.outcome === "partial" && (refund! < 1 || refund! >= t.labor_bani))) {
      throw new HttpError(400, "Suma returnată trebuie să fie mai mică decât manopera.");
    }
    const r = await d.db.updateTask(t.id, {
      dispute_resolution: input.outcome, dispute_refund_bani: refund!, dispute_note: note, dispute_resolved_at: d.now().toISOString(),
    }, ["disputed"]);
    if (!r) throw new HttpError(409, "Task-ul s-a schimbat între timp. Reîncarcă.");
    t = r;
  }

  const refundLabor = t.dispute_refund_bani ?? 0;
  const receiptBack = t.dispute_resolution === "refund" && !t.receipt_released_at ? t.receipt_bani ?? 0 : 0;
  const feeBack = Math.min(t.fee_bani, feeFor(refundLabor));
  if (refundLabor + receiptBack > 0) await refund(t, d, refundLabor + feeBack + receiptBack, feeBack);
  if (!receiptBack) await release(t, d, "receipt", t.receipt_bani ?? 0, ["disputed"]);
  if (t.labor_bani > refundLabor) {
    await release(t, d, "labor", t.labor_bani - refundLabor, ["disputed"]);
    return { status: "paid_out" as const };
  }
  await d.db.updateTask(t.id, { status: "refunded" }, ["disputed"]);
  return { status: "refunded" as const };
}

/** One refund per task: looked up in Stripe first (a lost DB write), then created under a fixed key. */
async function refund(t: Task, { db, stripe }: PayDeps, amount: number, feeBack: number) {
  const existing = await stripe.refunds.list({ charge: t.charge_id!, limit: 10 });
  const r = existing.data.find((x) => x.metadata?.task_id === t.id) ??
    await stripe.refunds.create({ charge: t.charge_id!, amount, metadata: { task_id: t.id } }, { idempotencyKey: `refund-${t.id}` });
  await db.addLedger({ task_id: t.id, kind: "refund", amount_bani: r.amount, stripe_object_id: r.id });
  // Negative fee entry: the ledger keeps capture = fee + transfers + refunds.
  if (feeBack) await db.addLedger({ task_id: t.id, kind: "fee", amount_bani: -feeBack, stripe_object_id: r.id });
}

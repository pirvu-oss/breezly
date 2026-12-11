import { loadTask } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import { captureAmount, validateReceipt } from "../_shared/money.ts";
import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

export type DoneInput = { taskId: string; receiptBani?: number; receiptPath?: string };

/** Provider marks the task done: captures labour + fee (+ receipt) and releases the rest of the hold. */
export async function markDone(userId: string, input: DoneInput, { db, stripe, now }: { db: Repo; stripe: Stripe; now: () => Date }) {
  const t = await loadTask(db, input.taskId);
  if (t.provider_id !== userId) throw new HttpError(403, "Doar prestatorul task-ului îl poate marca gata.");
  if (t.status === "done") return { status: "done" as const }; // repeated tap
  if (t.status !== "accepted" || !t.payment_intent_id) throw new HttpError(409, "Task-ul nu poate fi marcat gata acum.");

  const cat = await db.getCategory(t.category_id);
  const hasReceipt = input.receiptBani !== undefined || input.receiptPath !== undefined;
  let receiptBani = 0;
  if (cat?.requires_receipt) {
    if (input.receiptBani === undefined || !input.receiptPath?.startsWith(`${t.id}/`)) {
      throw new HttpError(400, "Fă o poză bonului și scrie suma.");
    }
    const err = validateReceipt(input.receiptBani, t.budget_bani);
    if (err) throw new HttpError(400, err);
    receiptBani = input.receiptBani;
  } else if (hasReceipt) {
    throw new HttpError(400, "Bonul e doar pentru Cumpărături.");
  }

  const amount = captureAmount({ laborBani: t.labor_bani, receiptBani });
  const pi = await stripe.paymentIntents.capture(t.payment_intent_id, { amount_to_capture: amount }, { idempotencyKey: `capture-${t.id}` });
  const chargeId = typeof pi.latest_charge === "string" ? pi.latest_charge : pi.latest_charge!.id;

  await db.updateTask(t.id, {
    status: "done", charge_id: chargeId, done_at: now().toISOString(),
    receipt_bani: cat?.requires_receipt ? receiptBani : null, receipt_path: input.receiptPath ?? null,
  }, ["accepted"]);
  await db.addLedger({ task_id: t.id, kind: "capture", amount_bani: amount, stripe_object_id: chargeId });
  await db.addLedger({ task_id: t.id, kind: "fee", amount_bani: t.fee_bani, stripe_object_id: chargeId });
  return { status: "done" as const };
}

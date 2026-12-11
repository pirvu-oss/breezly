import { HttpError } from "./http.ts";
import type { Repo, Task } from "./types.ts";

/** Task loaded for an action, or 404. */
export async function loadTask(db: Repo, id: string): Promise<Task> {
  const t = await db.getTask(id);
  if (!t) throw new HttpError(404, "Task inexistent");
  return t;
}

/** The card hold is in place: task is accepted and the hold is on the ledger. */
export async function markHeld(db: Repo, t: Task, piId: string, amount: number) {
  await db.updateTask(t.id, { status: "accepted", payment_intent_id: piId }, ["accepted", "needs_client_auth"]);
  await db.addLedger({ task_id: t.id, kind: "hold", amount_bani: amount, stripe_object_id: piId });
}

/** Undo a claim: task goes back to the public feed. */
export const reopen = (db: Repo, id: string) =>
  db.updateTask(id, { status: "open", provider_id: null, accepted_at: null, payment_intent_id: null }, ["accepted", "needs_client_auth"]);

import { loadTask, reopen } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

/** Free cancellation for the client stops this long before the task (design §5, "Anulare"). */
export const FREE_CANCEL_MS = 12 * 3600_000;

export type CancelDeps = { db: Repo; stripe: Stripe; now: () => Date };

/**
 * Cancel after someone accepted, before "Gata". The provider backs out → the task goes public again.
 * The client cancels at least 12h before → the task is cancelled. Either way the card hold is released.
 * shortcut: a late client cancellation (30% of labour to the provider) is refused for now; do it before real money.
 */
export async function cancelAccepted(userId: string, { taskId }: { taskId: string }, { db, stripe, now }: CancelDeps) {
  const t = await loadTask(db, taskId);
  const isClient = t.client_id === userId, isProvider = t.provider_id === userId;
  if (!isClient && !isProvider) throw new HttpError(403, "Nu e task-ul tău.");
  // After check-in the task has a history (photo, maybe a walk); sort it out in chat or a dispute instead.
  if (t.checked_in_at) throw new HttpError(409, "Prestatorul a făcut deja check-in. Vorbiți în chat.");
  if (isClient && Date.parse(t.scheduled_at) - now().getTime() < FREE_CANCEL_MS) {
    throw new HttpError(409, "Mai sunt sub 12 ore până la task. Vorbește cu prestatorul în chat.");
  }
  // Status first (guarded), so a task that just became "done" never loses its hold.
  const after = isProvider ? await reopen(db, taskId)
    : await db.updateTask(taskId, { status: "cancelled" }, ["accepted", "needs_client_auth"]);
  if (!after) throw new HttpError(409, "Task-ul nu mai poate fi anulat.");
  if (isProvider) await db.addBackout(taskId, userId).catch((e) => console.error("backout not noted", taskId, e));
  if (t.payment_intent_id) {
    // An uncancelled hold falls off the card by itself within 7 days; never fail the cancellation for it.
    await stripe.paymentIntents.cancel(t.payment_intent_id).catch((e) => console.error("cancel hold failed", taskId, e));
  }
  return { status: after.status };
}

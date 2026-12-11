import { loadTask, markHeld } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

/**
 * Client side of 3D Secure on a hold. First call returns the PaymentIntent secret for
 * handleNextAction; once the bank approved (PI requires_capture) it marks the task accepted.
 */
export async function confirmHold(userId: string, { taskId }: { taskId: string }, { db, stripe }: { db: Repo; stripe: Stripe }) {
  const t = await loadTask(db, taskId);
  if (t.client_id !== userId) throw new HttpError(403, "Doar clientul poate confirma plata.");
  if (t.status === "accepted") return { status: "accepted" as const };
  if (t.status !== "needs_client_auth" || !t.payment_intent_id) throw new HttpError(409, "Plata nu mai așteaptă confirmare.");
  const pi = await stripe.paymentIntents.retrieve(t.payment_intent_id);
  if (pi.status === "requires_capture") {
    await markHeld(db, t, pi.id, pi.amount);
    return { status: "accepted" as const };
  }
  return { status: "needs_client_auth" as const, clientSecret: pi.client_secret! };
}

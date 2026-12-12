import { loadTask, markHeld, reopen } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import { holdAmount } from "../_shared/money.ts";
import { type Stripe, stripeErrorCode } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

/** "Cere ajutor": the asked provider has the task to themselves this long. */
export const DIRECT_REQUEST_MS = 2 * 3600_000;

export type Deps = { db: Repo; stripe: Stripe; now: () => Date };

/** First verified provider to call this gets the task; the client's card is then held off-session. */
export async function acceptTask(userId: string, { taskId }: { taskId: string }, { db, stripe, now }: Deps) {
  const me = await db.getProfile(userId);
  if (!me?.id_verified || !me.payouts_enabled || me.banned_at) throw new HttpError(403, "Contul tău de prestator nu e încă verificat.");
  const task = await loadTask(db, taskId);
  if (task.client_id === userId) throw new HttpError(400, "Nu poți accepta propriul task.");
  if (task.requested_provider_id && task.requested_provider_id !== userId &&
      now().getTime() - Date.parse(task.created_at) < DIRECT_REQUEST_MS) {
    throw new HttpError(409, "Clientul a cerut ajutorul altui vecin. Încearcă mai târziu.");
  }

  const acceptedAt = now().toISOString();
  const t = await db.updateTask(taskId, { provider_id: userId, status: "accepted", accepted_at: acceptedAt }, ["open"]);
  if (!t) throw new HttpError(409, "Task-ul a fost luat");

  const client = await db.getProfile(t.client_id);
  if (!client?.stripe_customer_id || !client.default_payment_method) {
    await reopen(db, taskId);
    throw new HttpError(402, "Plata clientului a eșuat");
  }

  const amount = holdAmount({ laborBani: t.labor_bani, budgetBani: t.budget_bani });
  let createdPi: string | undefined;
  try {
    const pi = await stripe.paymentIntents.create({
      amount, currency: "ron", customer: client.stripe_customer_id, payment_method: client.default_payment_method,
      off_session: true, confirm: true, capture_method: "manual", metadata: { task_id: taskId },
    }, { idempotencyKey: `hold-${taskId}-${acceptedAt}` });
    createdPi = pi.id;
    if (pi.status !== "requires_capture") throw Object.assign(new Error(pi.status), { code: "unexpected_status" });
    await markHeld(db, t, pi.id, amount);
    return { status: "accepted" as const };
  } catch (e) {
    const piId = (e as { raw?: { payment_intent?: { id?: string } } }).raw?.payment_intent?.id;
    if (stripeErrorCode(e) === "authentication_required" && piId) {
      // Bank wants 3D Secure: the client confirms in the app within 2h (release-due reopens otherwise).
      await db.updateTask(taskId, { status: "needs_client_auth", payment_intent_id: piId }, ["accepted"]);
      return { status: "needs_client_auth" as const };
    }
    console.error("hold failed", taskId, e);
    // Never leave money blocked on the client's card for a task that reopens.
    const toCancel = createdPi ?? piId;
    if (toCancel) await stripe.paymentIntents.cancel(toCancel).catch((c) => console.error("cancel failed", toCancel, c));
    await reopen(db, taskId);
    throw new HttpError(402, "Plata clientului a eșuat");
  }
}

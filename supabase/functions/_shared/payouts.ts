import { markHeld, reopen } from "./hold.ts";
import type { Stripe } from "./stripe.ts";
import type { LedgerKind, Repo, Task, TaskStatus } from "./types.ts";

export type PayDeps = { db: Repo; stripe: Stripe; now: () => Date };

export const RECEIPT_DELAY_MS = 30 * 60_000;
export const LABOR_DELAY_MS = 48 * 3600_000;
export const CLIENT_AUTH_MS = 2 * 3600_000;
export const HOLD_EXPIRY_MS = 6.5 * 24 * 3600_000; // Stripe drops uncaptured holds after 7 days

/**
 * Transfers part of the task's charge to the provider. Safe to repeat: the Stripe idempotency
 * key, the released_at guard and the ledger's unique key each stop a second transfer.
 * On failure nothing is marked, so the next run retries.
 */
export async function release(
  t: Task, { db, stripe, now }: PayDeps, what: "receipt" | "labor",
  amount = what === "receipt" ? t.receipt_bani ?? 0 : t.labor_bani, from: TaskStatus[] = ["done"],
) {
  const releasedAt = what === "receipt" ? t.receipt_released_at : t.labor_released_at;
  if (amount <= 0 || releasedAt) return;
  const provider = t.provider_id ? await db.getProfile(t.provider_id) : null;
  if (!provider?.stripe_account_id || !t.charge_id) throw new Error(`task ${t.id}: no destination or charge`);

  // A transfer made earlier whose DB write was lost: record it instead of paying again.
  const existing = await stripe.transfers.list({ transfer_group: t.id, limit: 10 });
  const tr = existing.data.find((x) => x.metadata?.part === what) ?? await stripe.transfers.create({
    amount, currency: "ron", destination: provider.stripe_account_id, source_transaction: t.charge_id,
    transfer_group: t.id, metadata: { task_id: t.id, part: what },
    // Stripe replays a failed request's error for 24h under the same key; the hour suffix lets a
    // fixed account be paid within the hour. Concurrent runs in the same hour still share a key.
  }, { idempotencyKey: `${what}-${t.id}-${Math.floor(now().getTime() / 3600_000)}` });

  const at = now().toISOString();
  const patch = what === "receipt" ? { receipt_released_at: at } : { labor_released_at: at, status: "paid_out" as const };
  Object.assign(t, await db.updateTask(t.id, patch, from) ?? patch);
  await db.addLedger({ task_id: t.id, kind: `${what}_transfer` as LedgerKind, amount_bani: amount, stripe_object_id: tr.id });
}

export const releaseReceipt = (t: Task, d: PayDeps) => release(t, d, "receipt");
export const releaseLabor = (t: Task, d: PayDeps) => release(t, d, "labor");

const age = (iso: string | null, now: Date) => (iso ? now.getTime() - Date.parse(iso) : 0);

/** Cron job (every 5 min). Each task is handled on its own: one failure never blocks the rest. */
export async function runReleaseDue(d: PayDeps) {
  const { db, stripe } = d;
  const now = d.now();
  const out = { receipts: 0, labor: 0, reopened: 0, expired: 0, errors: 0 };
  const tasks = await db.listTasks(["done", "needs_client_auth", "accepted"]);
  for (const t of tasks) {
    try {
      if (t.status === "done") {
        if (t.receipt_bani && !t.receipt_released_at && age(t.done_at, now) > RECEIPT_DELAY_MS) {
          await releaseReceipt(t, d); out.receipts++;
        }
        if (age(t.done_at, now) > LABOR_DELAY_MS) { await releaseLabor(t, d); out.labor++; }
      } else if (t.status === "needs_client_auth" && age(t.accepted_at, now) > CLIENT_AUTH_MS) {
        const pi = t.payment_intent_id ? await stripe.paymentIntents.retrieve(t.payment_intent_id) : null;
        if (pi?.status === "requires_capture") { await markHeld(db, t, pi.id, pi.amount); continue; }
        if (pi && pi.status !== "canceled") await stripe.paymentIntents.cancel(pi.id);
        await reopen(db, t.id); out.reopened++;
      } else if (t.status === "accepted" && age(t.accepted_at, now) > HOLD_EXPIRY_MS) {
        if (t.payment_intent_id) await stripe.paymentIntents.cancel(t.payment_intent_id);
        await db.updateTask(t.id, { status: "expired" }, ["accepted"]); out.expired++;
      }
    } catch (e) {
      out.errors++;
      console.error("release-due", t.id, t.status, e);
    }
  }
  return out;
}

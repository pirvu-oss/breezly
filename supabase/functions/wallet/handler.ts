import { HttpError } from "../_shared/http.ts";
import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

export type WalletDeps = { db: Repo; stripe: Stripe; now?: () => Date };

/** All amounts in bani. Money sits in the provider's own Stripe balance, never with Beezly. */
export type Wallet = {
  available: number;
  pending: number;
  payoutsEnabled: boolean;
  payouts: { id: string; amount: number; status: string; arrivalDate: number }[];
  earnings: { id: string; amount: number; created: number; taskId: string | null; part: string | null }[];
};
export type PayoutResult = { payoutId: string; amount: number; arrivalDate: number };

const ron = (xs: { amount: number; currency: string }[] = []) =>
  xs.filter((x) => x.currency === "ron").reduce((sum, x) => sum + x.amount, 0);

/**
 * The provider's wallet. `get`: balance (available / pending), last payouts and earnings.
 * `payout`: sends everything available to their IBAN. Payouts are manual, so the balance waits for "Retrage".
 */
export async function wallet(userId: string, body: { action?: unknown }, deps: WalletDeps): Promise<Wallet | PayoutResult> {
  const { db, stripe, now = () => new Date() } = deps;
  const profile = await db.getProfile(userId);
  const acct = profile?.stripe_account_id;
  if (!profile || !acct) throw new HttpError(400, "Devino întâi prestator ca să ai portofel");
  const opts = { stripeAccount: acct };

  const account = await stripe.accounts.retrieve(acct);
  if (account.settings?.payouts?.schedule?.interval !== "manual") {
    await stripe.accounts.update(acct, { settings: { payouts: { schedule: { interval: "manual" } } } });
  }
  const balance = await stripe.balance.retrieve({}, opts);
  const available = ron(balance.available);

  if (body.action === "payout") {
    if (!profile.payouts_enabled) throw new HttpError(400, "Termină verificarea la Stripe ca să poți retrage");
    if (available <= 0) throw new HttpError(400, "Nu ai bani disponibili de retras");
    // A double tap within the same minute gets the same key, so Stripe makes one payout.
    const p = await stripe.payouts.create({ amount: available, currency: "ron" },
      { ...opts, idempotencyKey: `payout-${userId}-${available}-${Math.floor(now().getTime() / 60_000)}` });
    return { payoutId: p.id, amount: p.amount, arrivalDate: p.arrival_date };
  }

  const [payouts, transfers] = await Promise.all([
    stripe.payouts.list({ limit: 20 }, opts),
    stripe.transfers.list({ destination: acct, limit: 20 }),
  ]);
  return {
    available,
    pending: ron(balance.pending),
    payoutsEnabled: profile.payouts_enabled,
    payouts: payouts.data.map((p) => ({ id: p.id, amount: p.amount, status: p.status, arrivalDate: p.arrival_date })),
    earnings: transfers.data.map((t) => ({
      id: t.id, amount: t.amount, created: t.created,
      taskId: t.metadata?.task_id ?? null, part: t.metadata?.part ?? null,
    })),
  };
}

import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

/** Applies a verified Stripe event. Idempotent: every branch sets absolute values. */
export async function handleEvent(event: Stripe.Event, db: Repo): Promise<void> {
  switch (event.type) {
    case "account.updated": {
      const a = event.data.object as Stripe.Account;
      const payouts = !!a.payouts_enabled;
      await db.updateProfileByAccount(a.id, {
        payouts_enabled: payouts,
        id_verified: payouts && (a.requirements?.currently_due?.length ?? 0) === 0,
      });
      return;
    }
    default:
      return; // ignored
  }
}

import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

/** Applies a verified Stripe event. Idempotent: every branch sets absolute values. */
export type WebhookOpts = {
  /** Beta: Test mode verifies no real ID; admin sets id_verified by hand after a video call. */
  betaManualId?: boolean;
};

export async function handleEvent(event: Stripe.Event, db: Repo, opts: WebhookOpts = {}): Promise<void> {
  switch (event.type) {
    case "account.updated": {
      const a = event.data.object as Stripe.Account;
      const payouts = !!a.payouts_enabled;
      await db.updateProfileByAccount(a.id, opts.betaManualId ? { payouts_enabled: payouts } : {
        payouts_enabled: payouts,
        id_verified: payouts && (a.requirements?.currently_due?.length ?? 0) === 0,
      });
      return;
    }
    case "setup_intent.succeeded": {
      const si = event.data.object as Stripe.SetupIntent;
      const customer = typeof si.customer === "string" ? si.customer : si.customer?.id;
      const pm = typeof si.payment_method === "string" ? si.payment_method : si.payment_method?.id;
      if (customer && pm) await db.updateProfileByCustomer(customer, { default_payment_method: pm });
      return;
    }
    default:
      return; // ignored
  }
}

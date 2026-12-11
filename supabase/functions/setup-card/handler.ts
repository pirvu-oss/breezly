import { HttpError } from "../_shared/http.ts";
import { type Stripe, STRIPE_API_VERSION } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

/** Params for PaymentSheet in setup mode: saves the client's card for later off-session holds. */
export async function setupCard(userId: string, { db, stripe }: { db: Repo; stripe: Stripe }) {
  const profile = await db.getProfile(userId);
  if (!profile) throw new HttpError(404, "Profil inexistent");
  let customerId = profile.stripe_customer_id;
  if (!customerId) {
    const c = await stripe.customers.create({ metadata: { user_id: userId } }, { idempotencyKey: `cus-${userId}` });
    customerId = c.id;
    await db.updateProfile(userId, { stripe_customer_id: customerId });
  }
  const [key, si] = await Promise.all([
    stripe.ephemeralKeys.create({ customer: customerId }, { apiVersion: STRIPE_API_VERSION }),
    stripe.setupIntents.create({ customer: customerId, usage: "off_session", automatic_payment_methods: { enabled: true } }),
  ]);
  return { setupIntentClientSecret: si.client_secret!, ephemeralKey: key.secret!, customerId };
}

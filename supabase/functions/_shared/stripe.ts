import Stripe from "npm:stripe@20";

export type { Stripe };

/** Stripe client. Beta runs on Test mode only: refuses anything but an sk_test_ key. */
export function getStripe(): Stripe {
  const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  if (!key.startsWith("sk_test_")) throw new Error("STRIPE_SECRET_KEY must be a Stripe test key (sk_test_...)");
  return new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
}

/** Stripe's error code for a card error, e.g. "authentication_required", "card_declined". */
export const stripeErrorCode = (e: unknown): string | undefined =>
  (e as { code?: string })?.code ?? (e as { raw?: { code?: string } })?.raw?.code;

/** API version this server talks; ephemeral keys for the mobile PaymentSheet must use the same. */
export const STRIPE_API_VERSION: string = (Stripe as unknown as { API_VERSION: string }).API_VERSION;

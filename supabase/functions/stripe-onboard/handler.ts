import { HttpError } from "../_shared/http.ts";
import type { Stripe } from "../_shared/stripe.ts";
import type { Repo } from "../_shared/types.ts";

export type OnboardDeps = { db: Repo; stripe: Stripe; returnUrl?: string };

/** Creates (once) the provider's Express account and returns a fresh onboarding link. */
export async function onboard(userId: string, { db, stripe, returnUrl = "beezly://provider/onboard" }: OnboardDeps) {
  const tax = await db.getTaxInfo(userId);
  if (!tax) throw new HttpError(400, "Completează întâi datele fiscale");
  const profile = await db.getProfile(userId);
  if (!profile) throw new HttpError(404, "Profil inexistent");

  let accountId = profile.stripe_account_id;
  if (!accountId) {
    const [first, ...rest] = tax.legal_name.trim().split(/\s+/);
    const [year, month, day] = tax.birth_date.split("-").map(Number);
    const acct = await stripe.accounts.create({
      type: "express",
      country: "RO",
      business_type: "individual",
      capabilities: { transfers: { requested: true } },
      // Providers only receive transfers; they never take card payments themselves.
      tos_acceptance: { service_agreement: "recipient" },
      // Earnings wait in the provider's Stripe balance until they press "Retrage" in the wallet.
      settings: { payouts: { schedule: { interval: "manual" } } },
      individual: { first_name: first, last_name: rest.join(" ") || first, dob: { day, month, year } },
      metadata: { user_id: userId },
    }, { idempotencyKey: `acct-${userId}` });
    accountId = acct.id;
  }
  await db.updateProfile(userId, { stripe_account_id: accountId, is_provider: true });

  const link = await stripe.accountLinks.create({
    account: accountId, type: "account_onboarding", return_url: returnUrl, refresh_url: returnUrl,
  });
  return { url: link.url };
}

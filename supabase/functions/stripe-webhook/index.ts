import { SupabaseRepo } from "../_shared/db.ts";
import { json } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { handleEvent, verifyEvent } from "./handler.ts";

const stripe = getStripe();
const secrets = [Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "", Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET") ?? ""];
const repo = new SupabaseRepo();
const opts = { betaManualId: Deno.env.get("BETA_MANUAL_ID") === "true" };

Deno.serve(async (req) => {
  const sig = req.headers.get("stripe-signature") ?? "";
  let event;
  try {
    event = await verifyEvent(stripe, await req.text(), sig, secrets);
  } catch {
    return json({ error: "bad signature" }, 400);
  }
  try {
    await handleEvent(event, repo, opts);
    return json({ received: true });
  } catch (e) {
    console.error(event.type, event.id, e);
    return json({ error: "handler failed" }, 500); // Stripe retries
  }
});

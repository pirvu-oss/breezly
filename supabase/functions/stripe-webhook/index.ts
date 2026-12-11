import { SupabaseRepo } from "../_shared/db.ts";
import { json } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { handleEvent } from "./handler.ts";

const stripe = getStripe();
const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET")!;
const repo = new SupabaseRepo();

Deno.serve(async (req) => {
  const sig = req.headers.get("stripe-signature") ?? "";
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), sig, secret);
  } catch {
    return json({ error: "bad signature" }, 400);
  }
  try {
    await handleEvent(event, repo);
    return json({ received: true });
  } catch (e) {
    console.error(event.type, event.id, e);
    return json({ error: "handler failed" }, 500); // Stripe retries
  }
});

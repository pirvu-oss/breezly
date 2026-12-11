import { assertEquals } from "jsr:@std/assert@1";
import type { Stripe } from "../_shared/stripe.ts";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { handleEvent } from "../stripe-webhook/handler.ts";
import { setupCard } from "./handler.ts";

Deno.test("setup-card creates the Stripe customer once and returns PaymentSheet params", async () => {
  const db = new FakeRepo();
  db.addProfile({ id: "u1" });
  const { stripe, calls, count } = fakeStripe();
  const r1 = await setupCard("u1", { db, stripe });
  const r2 = await setupCard("u1", { db, stripe });
  assertEquals(count("customers.create"), 1);
  assertEquals(r1.customerId, r2.customerId);
  assertEquals(db.profiles.get("u1")!.stripe_customer_id, r1.customerId);
  assertEquals([r1.setupIntentClientSecret, r1.ephemeralKey], ["seti_secret", "ek_test"]);
  const si = calls.find((c) => c.method === "setupIntents.create")!.args[0] as Record<string, any>;
  assertEquals([si.usage, si.automatic_payment_methods.enabled, si.customer], ["off_session", true, r1.customerId]);
});

Deno.test("setup_intent.succeeded stores the default payment method", async () => {
  const db = new FakeRepo();
  db.addProfile({ id: "u1", stripe_customer_id: "cus_9" });
  await handleEvent({ id: "evt", type: "setup_intent.succeeded",
    data: { object: { id: "seti_1", customer: "cus_9", payment_method: "pm_1" } } } as unknown as Stripe.Event, db);
  assertEquals(db.profiles.get("u1")!.default_payment_method, "pm_1");
});

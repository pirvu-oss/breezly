import { assertThrows } from "jsr:@std/assert@1";
import { getStripe } from "./stripe.ts";

Deno.test("getStripe refuses a live or missing key", () => {
  Deno.env.set("STRIPE_SECRET_KEY", "sk_live_123");
  assertThrows(() => getStripe(), Error, "sk_test_");
  Deno.env.delete("STRIPE_SECRET_KEY");
  assertThrows(() => getStripe(), Error, "sk_test_");
});

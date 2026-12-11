import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import type { Stripe } from "../_shared/stripe.ts";
import { verifyEvent } from "./handler.ts";

const stripe = { webhooks: { constructEventAsync: (_b: string, _s: string, secret: string) =>
  secret === "whsec_connect" ? Promise.resolve({ id: "evt", type: "account.updated" }) : Promise.reject(new Error("bad sig")) } } as unknown as Stripe;

Deno.test("review #3: event signed by the Connect endpoint secret is accepted", async () => {
  assertEquals((await verifyEvent(stripe, "{}", "sig", ["whsec_account", "whsec_connect"])).type, "account.updated");
});
Deno.test("review #3: no matching secret -> rejected", async () => {
  await assertRejects(() => verifyEvent(stripe, "{}", "sig", ["whsec_account", ""]));
});

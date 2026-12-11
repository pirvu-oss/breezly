import { assertEquals } from "jsr:@std/assert@1";
import type Stripe from "npm:stripe@20";
import { FakeRepo } from "../_shared/fake.ts";
import { handleEvent } from "./handler.ts";

const accountUpdated = (payouts: boolean, due: string[]) => ({
  id: "evt_1", type: "account.updated",
  data: { object: { id: "acct_1", payouts_enabled: payouts, requirements: { currently_due: due } } },
}) as unknown as Stripe.Event;

function repo() {
  const r = new FakeRepo();
  r.addProfile({ id: "p1", stripe_account_id: "acct_1" });
  return r;
}

Deno.test("account.updated with payouts enabled sets both flags", async () => {
  const r = repo();
  await handleEvent(accountUpdated(true, []), r);
  assertEquals([r.profiles.get("p1")!.payouts_enabled, r.profiles.get("p1")!.id_verified], [true, true]);
});

Deno.test("currently_due non-empty leaves id_verified false", async () => {
  const r = repo();
  await handleEvent(accountUpdated(true, ["individual.id_number"]), r);
  assertEquals([r.profiles.get("p1")!.payouts_enabled, r.profiles.get("p1")!.id_verified], [true, false]);
});

Deno.test("same event twice gives same result", async () => {
  const r = repo();
  await handleEvent(accountUpdated(true, []), r);
  await handleEvent(accountUpdated(true, []), r);
  assertEquals([r.profiles.get("p1")!.payouts_enabled, r.profiles.get("p1")!.id_verified], [true, true]);
});

Deno.test("unknown events are ignored", async () => {
  const r = repo();
  await handleEvent({ id: "evt_2", type: "charge.refunded", data: { object: {} } } as unknown as Stripe.Event, r);
  assertEquals(r.profiles.get("p1")!.payouts_enabled, false);
});

Deno.test("BETA_MANUAL_ID: webhook never overwrites a manual id_verified", async () => {
  const r = repo();
  r.profiles.get("p1")!.id_verified = true;
  await handleEvent(accountUpdated(true, ["individual.verification.document"]), r, { betaManualId: true });
  assertEquals([r.profiles.get("p1")!.payouts_enabled, r.profiles.get("p1")!.id_verified], [true, true]);
});

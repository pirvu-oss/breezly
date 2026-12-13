import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { HttpError } from "../_shared/http.ts";
import { onboard } from "./handler.ts";

function setup(withTax = true) {
  const db = new FakeRepo();
  db.addProfile({ id: "u1" });
  if (withTax) db.tax.set("u1", { user_id: "u1", legal_name: "Ion Popescu", cnp: "1900101123456", address: "Str. X 1", birth_date: "1990-01-01" });
  return { db, ...fakeStripe() };
}

Deno.test("no tax info -> 400", async () => {
  const { db, stripe } = setup(false);
  const e = await assertRejects(() => onboard("u1", { db, stripe }), HttpError);
  assertEquals([e.status, e.message], [400, "Completează întâi datele fiscale"]);
});

Deno.test("creates an RO Express account with transfers, marks provider, returns url", async () => {
  const { db, stripe, calls } = setup();
  const res = await onboard("u1", { db, stripe });
  assertEquals(res.url, "https://connect.stripe.com/setup/x");
  const p = calls.find((c) => c.method === "accounts.create")!.args[0] as Record<string, any>;
  assertEquals([p.country, p.type, p.capabilities.transfers.requested, p.individual.first_name, p.individual.dob],
    ["RO", "express", true, "Ion", { day: 1, month: 1, year: 1990 }]);
  assertEquals(db.profiles.get("u1")!.is_provider, true);
  assertEquals(db.profiles.get("u1")!.stripe_account_id, "acct_1");
});

Deno.test("second call reuses the existing account", async () => {
  const { db, stripe, count } = setup();
  await onboard("u1", { db, stripe });
  await onboard("u1", { db, stripe });
  assertEquals(count("accounts.create"), 1);
  assertEquals(count("accountLinks.create"), 2);
});

Deno.test("review #5: transfers-only account uses the recipient service agreement", async () => {
  const { db, stripe, calls } = setup();
  await onboard("u1", { db, stripe });
  const p = calls.find((c) => c.method === "accounts.create")!.args[0] as Record<string, any>;
  assertEquals(p.tos_acceptance, { service_agreement: "recipient" });
});

Deno.test("new accounts keep earnings until the provider withdraws (manual payouts)", async () => {
  const { db, stripe, calls } = setup();
  await onboard("u1", { db, stripe });
  const p = calls.find((c) => c.method === "accounts.create")!.args[0] as Record<string, any>;
  assertEquals(p.settings, { payouts: { schedule: { interval: "manual" } } });
});

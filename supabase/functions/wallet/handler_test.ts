import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { HttpError } from "../_shared/http.ts";
import { type PayoutResult, wallet, type Wallet } from "./handler.ts";

const now = () => new Date("2026-12-13T12:00:30Z");

function setup(over: Record<string, (...a: any[]) => unknown> = {}, profile: Record<string, unknown> = {}) {
  const db = new FakeRepo();
  db.addProfile({ id: "p1", is_provider: true, stripe_account_id: "acct_p1", payouts_enabled: true, ...profile });
  return { db, ...fakeStripe(over) };
}

Deno.test("no Connect account -> 400, nothing asked from Stripe", async () => {
  const { db, stripe, calls } = setup({}, { stripe_account_id: null });
  const e = await assertRejects(() => wallet("p1", {}, { db, stripe, now }), HttpError);
  assertEquals([e.status, e.message], [400, "Devino întâi prestator ca să ai portofel"]);
  assertEquals(calls.length, 0);
});

Deno.test("get: switches payouts to manual once, returns RON balance, payouts and earnings", async () => {
  const { db, stripe, calls, count } = setup({
    "balance.retrieve": () => ({ available: [{ amount: 12345, currency: "ron" }, { amount: 99, currency: "eur" }], pending: [{ amount: 3000, currency: "ron" }] }),
    "payouts.list": () => ({ data: [{ id: "po_1", amount: 5000, status: "paid", arrival_date: 1765000000 }] }),
    "transfers.list": () => ({ data: [{ id: "tr_1", amount: 3000, created: 1765000000, metadata: { task_id: "t1", part: "labor" } }] }),
  });
  const w = await wallet("p1", {}, { db, stripe, now }) as Wallet;
  assertEquals([w.available, w.pending, w.payoutsEnabled], [12345, 3000, true]);
  assertEquals(w.payouts, [{ id: "po_1", amount: 5000, status: "paid", arrivalDate: 1765000000 }]);
  assertEquals(w.earnings, [{ id: "tr_1", amount: 3000, created: 1765000000, taskId: "t1", part: "labor" }]);
  assertEquals(count("accounts.update"), 1);
  const upd = calls.find((c) => c.method === "accounts.update")!;
  assertEquals(upd.args, ["acct_p1", { settings: { payouts: { schedule: { interval: "manual" } } } }]);
  assertEquals((calls.find((c) => c.method === "balance.retrieve")!.args[1] as Record<string, string>).stripeAccount, "acct_p1");
  assertEquals((calls.find((c) => c.method === "transfers.list")!.args[0] as Record<string, unknown>).destination, "acct_p1");
});

Deno.test("get: an account already on manual payouts is not updated again", async () => {
  const { db, stripe, count } = setup({ "accounts.retrieve": () => ({ settings: { payouts: { schedule: { interval: "manual" } } } }) });
  await wallet("p1", {}, { db, stripe, now });
  assertEquals(count("accounts.update"), 0);
});

Deno.test("payout with nothing available -> 400, no payout created", async () => {
  const { db, stripe, count } = setup({ "balance.retrieve": () => ({ available: [{ amount: 0, currency: "ron" }], pending: [] }) });
  const e = await assertRejects(() => wallet("p1", { action: "payout" }, { db, stripe, now }), HttpError);
  assertEquals([e.status, e.message], [400, "Nu ai bani disponibili de retras"]);
  assertEquals(count("payouts.create"), 0);
});

Deno.test("payout before Stripe verification is done -> 400", async () => {
  const { db, stripe, count } = setup({ "balance.retrieve": () => ({ available: [{ amount: 5000, currency: "ron" }], pending: [] }) },
    { payouts_enabled: false });
  const e = await assertRejects(() => wallet("p1", { action: "payout" }, { db, stripe, now }), HttpError);
  assertEquals(e.message, "Termină verificarea la Stripe ca să poți retrage");
  assertEquals(count("payouts.create"), 0);
});

Deno.test("payout sends the whole available RON balance, on the provider's account, with a per-minute key", async () => {
  const { db, stripe, calls } = setup({ "balance.retrieve": () => ({ available: [{ amount: 12345, currency: "ron" }], pending: [] }) });
  const r = await wallet("p1", { action: "payout" }, { db, stripe, now }) as PayoutResult;
  assertEquals(r.amount, 12345);
  const c = calls.find((x) => x.method === "payouts.create")!;
  assertEquals(c.args[0], { amount: 12345, currency: "ron" });
  assertEquals(c.args[1], { stripeAccount: "acct_p1", idempotencyKey: `payout-p1-12345-${Math.floor(now().getTime() / 60_000)}` });
});

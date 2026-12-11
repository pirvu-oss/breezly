import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { confirmDelivery } from "../confirm-delivery/handler.ts";
import { openDispute } from "../open-dispute/handler.ts";
import { releaseDue } from "../release-due/handler.ts";
import { FakeRepo } from "./fake.ts";
import { fakeStripe } from "./fake_stripe.ts";
import { HttpError } from "./http.ts";

const DONE = new Date("2026-12-11T12:00:00Z");
const MIN = 60_000, H = 60 * MIN;

function setup(over: Record<string, (...a: any[]) => unknown> = {}) {
  const db = new FakeRepo();
  db.addProfile({ id: "p1", stripe_account_id: "acct_1", payouts_enabled: true, id_verified: true });
  db.addTask({ id: "t1", category_id: "shopping", labor_bani: 3000, budget_bani: 20000, receipt_bani: 18750, status: "done",
    provider_id: "p1", payment_intent_id: "pi_1", charge_id: "ch_1", done_at: DONE.toISOString(), accepted_at: DONE.toISOString() });
  const f = fakeStripe(over);
  let clock = DONE;
  const deps = { db, stripe: f.stripe, now: () => clock };
  return { db, ...f, deps, at: (ms: number) => { clock = new Date(DONE.getTime() + ms); } };
}
const transfers = (calls: { method: string; args: unknown[] }[]) =>
  calls.filter((c) => c.method === "transfers.create").map((c) => [(c.args[0] as any).amount, (c.args[1] as any).idempotencyKey.replace(/-\d+$/, "")]);
const rawKeys = (calls: { method: string; args: unknown[] }[]) =>
  calls.filter((c) => c.method === "transfers.create").map((c) => (c.args[1] as any).idempotencyKey as string);

Deno.test("confirm releases receipt then labour, once, from the task's charge", async () => {
  const { db, calls, deps } = setup();
  await confirmDelivery("client", { taskId: "t1" }, deps);
  await confirmDelivery("client", { taskId: "t1" }, deps);
  assertEquals(transfers(calls), [[18750, "receipt-t1"], [3000, "labor-t1"]]);
  const p = calls.find((c) => c.method === "transfers.create")!.args[0] as any;
  assertEquals([p.destination, p.source_transaction, p.currency], ["acct_1", "ch_1", "ron"]);
  const t = db.tasks.get("t1")!;
  assertEquals(t.status, "paid_out");
  assertEquals(db.ledger.map((l) => [l.kind, l.amount_bani]), [["receipt_transfer", 18750], ["labor_transfer", 3000]]);
});

Deno.test("only the client confirms", async () => {
  const { deps } = setup();
  const e = await assertRejects(() => confirmDelivery("p1", { taskId: "t1" }, deps), HttpError);
  assertEquals(e.status, 403);
});

Deno.test("release-due at 31 min releases receipt but not labour", async () => {
  const { db, calls, deps, at } = setup();
  at(31 * MIN);
  await releaseDue(deps);
  assertEquals(transfers(calls), [[18750, "receipt-t1"]]);
  assertEquals([db.tasks.get("t1")!.status, db.tasks.get("t1")!.labor_released_at], ["done", null]);
});

Deno.test("release-due twice after 48h -> exactly one labour transfer", async () => {
  const { db, calls, deps, at } = setup();
  at(48 * H + MIN);
  await releaseDue(deps);
  await releaseDue(deps);
  assertEquals(transfers(calls), [[18750, "receipt-t1"], [3000, "labor-t1"]]);
  assertEquals(db.tasks.get("t1")!.status, "paid_out");
});

Deno.test("disputed task -> no transfers", async () => {
  const { db, calls, deps, at } = setup();
  at(H);
  await openDispute("client", { taskId: "t1", text: "Lipsesc două produse de pe listă." }, deps);
  assertEquals(db.tasks.get("t1")!.status, "disputed");
  at(72 * H);
  await releaseDue(deps);
  assertEquals(transfers(calls), []);
});

Deno.test("dispute after 48h or by someone else is refused", async () => {
  const { deps, at } = setup();
  at(48 * H + MIN);
  assertEquals((await assertRejects(() => openDispute("client", { taskId: "t1", text: "Prea târziu, dar încerc." }, deps), HttpError)).status, 409);
  at(H);
  assertEquals((await assertRejects(() => openDispute("p1", { taskId: "t1", text: "Nu sunt clientul aici." }, deps), HttpError)).status, 403);
});

Deno.test("transfer fails (payouts off) -> stays unreleased, next run retries", async () => {
  let fail = true;
  const { db, calls, deps, at } = setup({
    "transfers.create": (p: { amount: number }) => {
      if (fail) throw Object.assign(new Error("payouts disabled"), { code: "account_invalid" });
      return { id: `tr_${p.amount}`, amount: p.amount };
    },
  });
  at(49 * H);
  await releaseDue(deps);
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.receipt_released_at, t.labor_released_at, db.ledger.length], ["done", null, null, 0]);
  fail = false;
  await releaseDue(deps);
  assertEquals(db.tasks.get("t1")!.status, "paid_out");
  // retried with the same idempotency keys, so Stripe can never pay twice
  assertEquals(transfers(calls).slice(-2), [[18750, "receipt-t1"], [3000, "labor-t1"]]);
  assertEquals(db.ledger.map((l) => l.kind), ["receipt_transfer", "labor_transfer"]);
});

Deno.test("needs_client_auth older than 2h -> PI cancelled, task open again", async () => {
  const { db, count, deps, at } = setup({ "paymentIntents.retrieve": (id: string) => ({ id, status: "requires_action" }) });
  db.addTask({ id: "t2", status: "needs_client_auth", provider_id: "p1", payment_intent_id: "pi_2", accepted_at: DONE.toISOString() });
  at(2 * H - MIN);
  await releaseDue(deps);
  assertEquals(db.tasks.get("t2")!.status, "needs_client_auth");
  at(2 * H + MIN);
  await releaseDue(deps);
  const t = db.tasks.get("t2")!;
  assertEquals([t.status, t.provider_id, t.payment_intent_id, count("paymentIntents.cancel")], ["open", null, null, 1]);
});

Deno.test("needs_client_auth that the client did confirm -> accepted, not reopened", async () => {
  const { db, deps, at } = setup({ "paymentIntents.retrieve": (id: string) => ({ id, status: "requires_capture", amount: 3240 }) });
  db.addTask({ id: "t2", status: "needs_client_auth", provider_id: "p1", payment_intent_id: "pi_2", accepted_at: DONE.toISOString() });
  at(2 * H + MIN);
  await releaseDue(deps);
  assertEquals(db.tasks.get("t2")!.status, "accepted");
});

Deno.test("accepted for more than 6.5 days -> hold cancelled, expired", async () => {
  const { db, count, deps, at } = setup();
  db.addTask({ id: "t3", status: "accepted", provider_id: "p1", payment_intent_id: "pi_3", accepted_at: DONE.toISOString() });
  at(6.5 * 24 * H + MIN);
  await releaseDue(deps);
  assertEquals([db.tasks.get("t3")!.status, count("paymentIntents.cancel")], ["expired", 1]);
});

Deno.test("review #4: retry after a failure uses a fresh key once the hour passed, without paying twice", async () => {
  let fail = true;
  const { db, calls, deps, at } = setup({
    "transfers.create": (p: { amount: number }) => {
      if (fail) throw Object.assign(new Error("no capability"), { code: "insufficient_capabilities_for_transfer" });
      return { id: `tr_${p.amount}`, amount: p.amount };
    },
  });
  at(49 * H);
  await releaseDue(deps);
  fail = false;
  at(50 * H + MIN);
  await releaseDue(deps);
  const keys = rawKeys(calls);
  assertEquals(new Set(keys).size, 3); // failed receipt key, then fresh receipt + labour keys
  assertEquals(db.tasks.get("t1")!.status, "paid_out");
});

Deno.test("review #4: transfer already made at Stripe (DB write lost) -> no second transfer, ledger filled", async () => {
  const { db, count, deps, at } = setup({
    "transfers.list": () => ({ data: [{ id: "tr_old", amount: 18750, metadata: { part: "receipt" } }, { id: "tr_old2", amount: 3000, metadata: { part: "labor" } }] }),
  });
  at(49 * H);
  await releaseDue(deps);
  assertEquals(count("transfers.create"), 0);
  assertEquals(db.ledger.map((l) => l.stripe_object_id), ["tr_old", "tr_old2"]);
  assertEquals(db.tasks.get("t1")!.status, "paid_out");
});

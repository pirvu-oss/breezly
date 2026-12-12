import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { HttpError } from "../_shared/http.ts";
import type { Task } from "../_shared/types.ts";
import { resolveDispute } from "./handler.ts";

const now = () => new Date("2026-12-12T15:00:00Z");
const note = "Am văzut pozele și chatul.";

// Shopping task: labour 30 lei, fee 2,40, receipt 187,50 captured.
function setup(task: Partial<Task> = {}, over: Record<string, (...a: any[]) => unknown> = {}) {
  const db = new FakeRepo();
  db.addProfile({ id: "admin", is_admin: true });
  db.addProfile({ id: "p1", stripe_account_id: "acct_1" });
  db.addTask({ id: "t1", category_id: "shopping", labor_bani: 3000, budget_bani: 20000, receipt_bani: 18750,
    status: "disputed", provider_id: "p1", charge_id: "ch_1", done_at: "2026-12-12T10:00:00Z", ...task });
  const f = fakeStripe(over);
  return { db, ...f, deps: { db, stripe: f.stripe, now } };
}
const sum = (db: FakeRepo, kind: string) => db.ledger.filter((l) => l.kind === kind).reduce((a, l) => a + l.amount_bani, 0);
async function rejects(p: () => Promise<unknown>, status: number, msg?: string) {
  const e = await assertRejects(p, HttpError);
  assertEquals(e.status, status);
  if (msg) assertEquals(e.message, msg);
}

Deno.test("only an admin", async () => {
  const { deps } = setup();
  await rejects(() => resolveDispute("p1", { taskId: "t1", outcome: "pay", note }, deps), 403);
});

Deno.test("task without a dispute -> 409", async () => {
  const { deps } = setup({ status: "done" });
  await rejects(() => resolveDispute("admin", { taskId: "t1", outcome: "pay", note }, deps), 409);
});

Deno.test("a decision needs reasons", async () => {
  const { count, deps } = setup();
  await rejects(() => resolveDispute("admin", { taskId: "t1", outcome: "pay", note: "ok" }, deps), 400);
  assertEquals(count("transfers.create"), 0);
});

Deno.test("pay: receipt + full labour to the provider, paid_out", async () => {
  const { db, count, deps } = setup();
  assertEquals(await resolveDispute("admin", { taskId: "t1", outcome: "pay", note }, deps), { status: "paid_out" });
  assertEquals([sum(db, "receipt_transfer"), sum(db, "labor_transfer"), count("refunds.create")], [18750, 3000, 0]);
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.dispute_resolution, t.dispute_note, t.dispute_resolved_at], ["paid_out", "pay", note, now().toISOString()]);
});

Deno.test("partial 10 lei: client gets 10 + 0,80 back, provider gets receipt + 20 lei, ledger balances", async () => {
  const { db, calls, deps } = setup();
  await resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 1000, note }, deps);
  const [params, opts] = calls.find((c) => c.method === "refunds.create")!.args as [{ charge: string; amount: number }, { idempotencyKey: string }];
  assertEquals([params.charge, params.amount, opts.idempotencyKey], ["ch_1", 1080, "refund-t1"]);
  assertEquals([sum(db, "refund"), sum(db, "receipt_transfer"), sum(db, "labor_transfer"), sum(db, "fee")], [1080, 18750, 2000, -80]);
  assertEquals(db.tasks.get("t1")!.status, "paid_out");
});

Deno.test("partial amount must be below the labour", async () => {
  const { deps } = setup();
  await rejects(() => resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 3000, note }, deps), 400);
  await rejects(() => resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 0, note }, deps), 400);
});

Deno.test("refund with the receipt not yet paid: everything back to the client, refunded", async () => {
  const { db, count, deps } = setup();
  assertEquals(await resolveDispute("admin", { taskId: "t1", outcome: "refund", note }, deps), { status: "refunded" });
  assertEquals([sum(db, "refund"), count("transfers.create"), sum(db, "fee")], [3000 + 240 + 18750, 0, -240]);
  assertEquals(db.tasks.get("t1")!.status, "refunded");
});

Deno.test("refund after the receipt was paid: receipt stays with the provider", async () => {
  const { db, count, deps } = setup({ receipt_released_at: "2026-12-12T10:30:00Z" });
  await resolveDispute("admin", { taskId: "t1", outcome: "refund", note }, deps);
  assertEquals([sum(db, "refund"), count("transfers.create")], [3240, 0]);
});

Deno.test("second run moves no money", async () => {
  const { db, count, deps } = setup();
  await resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 1000, note }, deps);
  assertEquals(await resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 1000, note }, deps), { status: "paid_out" });
  assertEquals([count("refunds.create"), count("transfers.create"), db.ledger.length], [1, 2, 4]);
});

Deno.test("refund done, transfer failed: the retry only transfers, and keeps the first decision", async () => {
  let fail = true;
  const refunds: { id: string; amount: number; metadata: Record<string, string> }[] = [];
  const { db, count, deps } = setup({}, {
    "refunds.create": (p: { amount: number; metadata: Record<string, string> }) => {
      const r = { id: "re_x", amount: p.amount, metadata: p.metadata };
      refunds.push(r);
      return r;
    },
    "refunds.list": () => ({ data: refunds }),
    "transfers.create": (p: { amount: number }) => {
      if (fail) throw new Error("network");
      return { id: `tr_${p.amount}`, amount: p.amount };
    },
  });
  await assertRejects(() => resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 1000, note }, deps));
  assertEquals(db.tasks.get("t1")!.status, "disputed");
  fail = false;
  await rejects(() => resolveDispute("admin", { taskId: "t1", outcome: "pay", note }, deps), 409);
  await resolveDispute("admin", { taskId: "t1", outcome: "partial", refundBani: 1000, note }, deps);
  assertEquals([count("refunds.create"), sum(db, "refund"), sum(db, "labor_transfer"), db.tasks.get("t1")!.status], [1, 1080, 2000, "paid_out"]);
});

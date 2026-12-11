import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { HttpError } from "../_shared/http.ts";
import { markDone } from "./handler.ts";

const now = () => new Date("2026-12-11T15:00:00Z");
function setup(category = "shopping") {
  const db = new FakeRepo();
  db.addTask({ id: "t1", category_id: category, labor_bani: 3000, budget_bani: category === "shopping" ? 20000 : 0,
    status: "accepted", provider_id: "p1", payment_intent_id: "pi_1" });
  const f = fakeStripe();
  return { db, ...f, deps: { db, stripe: f.stripe, now } };
}

async function rejects400(p: () => Promise<unknown>, msg: string) {
  const e = await assertRejects(p, HttpError);
  assertEquals([e.status, e.message], [400, msg]);
}

Deno.test("receipt over budget -> 400, nothing captured", async () => {
  const { count, deps } = setup();
  await rejects400(() => markDone("p1", { taskId: "t1", receiptBani: 20001, receiptPath: "t1/a.jpg" }, deps), "Suma de pe bon depășește bugetul.");
  assertEquals(count("paymentIntents.capture"), 0);
});

Deno.test("shopping without photo -> 400", async () => {
  const { count, deps } = setup();
  await rejects400(() => markDone("p1", { taskId: "t1", receiptBani: 18750 }, deps), "Fă o poză bonului și scrie suma.");
  assertEquals(count("paymentIntents.capture"), 0);
});

Deno.test("receipt photo outside the task folder -> 400", async () => {
  const { deps } = setup();
  await rejects400(() => markDone("p1", { taskId: "t1", receiptBani: 100, receiptPath: "t2/a.jpg" }, deps), "Fă o poză bonului și scrie suma.");
});

Deno.test("non-shopping with receipt -> 400", async () => {
  const { deps } = setup("assembly");
  await rejects400(() => markDone("p1", { taskId: "t1", receiptBani: 100, receiptPath: "t1/a.jpg" }, deps), "Bonul e doar pentru Cumpărături.");
});

Deno.test("shopping capture = labour + fee + receipt, task done, ledger capture + fee", async () => {
  const { db, calls, deps } = setup();
  assertEquals(await markDone("p1", { taskId: "t1", receiptBani: 18750, receiptPath: "t1/a.jpg" }, deps), { status: "done" });
  const [pi, params, opts] = calls.find((c) => c.method === "paymentIntents.capture")!.args as [string, { amount_to_capture: number }, { idempotencyKey: string }];
  assertEquals([pi, params.amount_to_capture, opts.idempotencyKey], ["pi_1", 21990, "capture-t1"]);
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.charge_id, t.receipt_bani, t.receipt_path, t.done_at], ["done", "ch_1", 18750, "t1/a.jpg", "2026-12-11T15:00:00.000Z"]);
  assertEquals(db.ledger, [
    { task_id: "t1", kind: "capture", amount_bani: 21990, stripe_object_id: "ch_1" },
    { task_id: "t1", kind: "fee", amount_bani: 240, stripe_object_id: "ch_1" },
  ]);
});

Deno.test("non-shopping capture = labour + fee", async () => {
  const { calls, deps } = setup("assembly");
  await markDone("p1", { taskId: "t1" }, deps);
  assertEquals((calls.find((c) => c.method === "paymentIntents.capture")!.args[1] as { amount_to_capture: number }).amount_to_capture, 3240);
});

Deno.test("called twice -> one capture", async () => {
  const { db, count, deps } = setup();
  const body = { taskId: "t1", receiptBani: 18750, receiptPath: "t1/a.jpg" };
  await markDone("p1", body, deps);
  assertEquals(await markDone("p1", body, deps), { status: "done" });
  assertEquals([count("paymentIntents.capture"), db.ledger.length], [1, 2]);
});

Deno.test("only the assigned provider", async () => {
  const { deps } = setup();
  const e = await assertRejects(() => markDone("p2", { taskId: "t1", receiptBani: 1, receiptPath: "t1/a.jpg" }, deps), HttpError);
  assertEquals(e.status, 403);
});

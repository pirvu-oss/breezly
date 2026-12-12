import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { HttpError } from "../_shared/http.ts";
import { confirmHold } from "../confirm-hold/handler.ts";
import { acceptTask } from "./handler.ts";

const now = () => new Date("2026-12-11T12:00:00Z");

function setup(over: Record<string, (...a: any[]) => unknown> = {}) {
  const db = new FakeRepo();
  db.addProfile({ id: "client", stripe_customer_id: "cus_c", default_payment_method: "pm_c" });
  db.addProfile({ id: "p1", id_verified: true, payouts_enabled: true, stripe_account_id: "acct_1" });
  db.addProfile({ id: "p2", id_verified: true, payouts_enabled: true, stripe_account_id: "acct_2" });
  db.addProfile({ id: "u", id_verified: false, payouts_enabled: false });
  db.addTask({ id: "t1", category_id: "shopping", labor_bani: 3000, budget_bani: 20000 });
  const f = fakeStripe(over);
  return { db, ...f, deps: { db, stripe: f.stripe, now } };
}

const cardError = (code: string, pi?: string) => Object.assign(new Error(code), { type: "StripeCardError", code, raw: { code, payment_intent: pi ? { id: pi } : undefined } });

Deno.test("accept holds labour + fee + budget off-session, manual capture", async () => {
  const { db, calls, deps } = setup();
  assertEquals(await acceptTask("p1", { taskId: "t1" }, deps), { status: "accepted" });
  const [params, opts] = calls.find((c) => c.method === "paymentIntents.create")!.args as [Record<string, unknown>, { idempotencyKey: string }];
  assertEquals([params.amount, params.currency, params.capture_method, params.off_session, params.confirm, params.customer, params.payment_method],
    [23240, "ron", "manual", true, true, "cus_c", "pm_c"]);
  assertEquals(opts.idempotencyKey, "hold-t1-2026-12-11T12:00:00.000Z");
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.provider_id, t.payment_intent_id], ["accepted", "p1", "pi_1"]);
  assertEquals(db.ledger, [{ task_id: "t1", kind: "hold", amount_bani: 23240, stripe_object_id: "pi_1" }]);
});

Deno.test("two concurrent accepts: exactly one wins, the other gets 409, Stripe called once", async () => {
  const { db, count, deps } = setup();
  const res = await Promise.allSettled([acceptTask("p1", { taskId: "t1" }, deps), acceptTask("p2", { taskId: "t1" }, deps)]);
  const ok = res.filter((r) => r.status === "fulfilled");
  const lost = res.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  assertEquals(ok.length, 1);
  assertEquals([lost[0].reason.status, lost[0].reason.message], [409, "Task-ul a fost luat"]);
  assertEquals(count("paymentIntents.create"), 1);
  assertEquals(db.tasks.get("t1")!.status, "accepted");
});

Deno.test("authentication_required -> needs_client_auth, PI kept", async () => {
  const { db, deps } = setup({ "paymentIntents.create": () => { throw cardError("authentication_required", "pi_3ds"); } });
  assertEquals(await acceptTask("p1", { taskId: "t1" }, deps), { status: "needs_client_auth" });
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.provider_id, t.payment_intent_id], ["needs_client_auth", "p1", "pi_3ds"]);
  assertEquals(db.ledger.length, 0);
});

Deno.test("card declined -> task back to open, provider cleared, 402", async () => {
  const { db, deps } = setup({ "paymentIntents.create": () => { throw cardError("card_declined"); } });
  const e = await assertRejects(() => acceptTask("p1", { taskId: "t1" }, deps), HttpError);
  assertEquals([e.status, e.message], [402, "Plata clientului a eșuat"]);
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.provider_id, t.accepted_at], ["open", null, null]);
});

Deno.test("unverified provider -> 403, nothing claimed", async () => {
  const { db, count, deps } = setup();
  const e = await assertRejects(() => acceptTask("u", { taskId: "t1" }, deps), HttpError);
  assertEquals(e.status, 403);
  assertEquals([db.tasks.get("t1")!.status, count("paymentIntents.create")], ["open", 0]);
});

Deno.test("client cannot accept own task", async () => {
  const { db, deps } = setup();
  db.profiles.get("client")!.id_verified = true;
  db.profiles.get("client")!.payouts_enabled = true;
  const e = await assertRejects(() => acceptTask("client", { taskId: "t1" }, deps), HttpError);
  assertEquals(e.status, 400);
});

Deno.test("confirm-hold returns client secret, then marks accepted once the bank approved", async () => {
  let piStatus = "requires_action";
  const { db, deps } = setup({
    "paymentIntents.create": () => { throw cardError("authentication_required", "pi_3ds"); },
    "paymentIntents.retrieve": (id: string) => ({ id, status: piStatus, client_secret: "pi_secret", amount: 23240 }),
  });
  await acceptTask("p1", { taskId: "t1" }, deps);
  await assertRejects(() => confirmHold("p1", { taskId: "t1" }, deps), HttpError); // only the client
  assertEquals(await confirmHold("client", { taskId: "t1" }, deps), { status: "needs_client_auth", clientSecret: "pi_secret" });
  piStatus = "requires_capture";
  assertEquals(await confirmHold("client", { taskId: "t1" }, deps), { status: "accepted" });
  assertEquals(db.tasks.get("t1")!.status, "accepted");
  assertEquals(db.ledger, [{ task_id: "t1", kind: "hold", amount_bani: 23240, stripe_object_id: "pi_3ds" }]);
});

Deno.test("review #1: off-session 3DS leaves PI in requires_payment_method -> server re-confirms with the saved card", async () => {
  const { calls, deps } = setup({
    "paymentIntents.create": () => { throw cardError("authentication_required", "pi_3ds"); },
    "paymentIntents.retrieve": (id: string) => ({ id, status: "requires_payment_method", client_secret: "pi_secret",
      last_payment_error: { code: "authentication_required", payment_method: { id: "pm_c" } } }),
  });
  await acceptTask("p1", { taskId: "t1" }, deps);
  assertEquals(await confirmHold("client", { taskId: "t1" }, deps), { status: "needs_client_auth", clientSecret: "pi_secret" });
  const c = calls.find((x) => x.method === "paymentIntents.confirm")!;
  assertEquals([c.args[0], (c.args[1] as any).payment_method, (c.args[1] as any).return_url], ["pi_3ds", "pm_c", "beezly://stripe-redirect"]);
});

Deno.test("review #2: hold created but unusable -> PI cancelled before the task reopens", async () => {
  const { db, calls, deps } = setup({ "paymentIntents.create": () => ({ id: "pi_x", status: "processing" }) });
  await assertRejects(() => acceptTask("p1", { taskId: "t1" }, deps), HttpError);
  assertEquals(calls.filter((c) => c.method === "paymentIntents.cancel").map((c) => c.args[0]), ["pi_x"]);
  assertEquals(db.tasks.get("t1")!.status, "open");
});

Deno.test("review #2: DB failure after the hold -> PI cancelled", async () => {
  const { db, calls, deps } = setup();
  db.addLedger = () => Promise.reject(new Error("db down"));
  await assertRejects(() => acceptTask("p1", { taskId: "t1" }, deps), HttpError);
  assertEquals(calls.filter((c) => c.method === "paymentIntents.cancel").length, 1);
});

Deno.test("direct request: another provider can't take it for 2h, the asked one can", async () => {
  const { db, count, deps } = setup();
  db.addTask({ id: "t2", requested_provider_id: "p1", created_at: "2026-12-11T11:00:00Z" });
  const e = await assertRejects(() => acceptTask("p2", { taskId: "t2" }, deps), HttpError);
  assertEquals([e.status, count("paymentIntents.create")], [409, 0]);
  assertEquals(await acceptTask("p1", { taskId: "t2" }, deps), { status: "accepted" });
});

Deno.test("direct request older than 2h is open to everyone", async () => {
  const { deps } = setup();
  deps.db.addTask({ id: "t2", requested_provider_id: "p1", created_at: "2026-12-11T09:59:00Z" });
  assertEquals(await acceptTask("p2", { taskId: "t2" }, deps), { status: "accepted" });
});

Deno.test("a suspended provider can't accept", async () => {
  const { db, deps } = setup();
  db.profiles.get("p1")!.banned_at = "2026-12-10T00:00:00Z";
  assertEquals((await assertRejects(() => acceptTask("p1", { taskId: "t1" }, deps), HttpError)).status, 403);
});

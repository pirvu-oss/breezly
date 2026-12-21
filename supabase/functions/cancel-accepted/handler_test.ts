import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { fakeStripe } from "../_shared/fake_stripe.ts";
import { HttpError } from "../_shared/http.ts";
import { cancelAccepted } from "./handler.ts";

const now = () => new Date("2026-12-11T12:00:00Z"); // the fake task is 24h later

function setup(task: Record<string, unknown> = {}) {
  const db = new FakeRepo();
  db.addTask({ id: "t1", provider_id: "p1", status: "accepted", payment_intent_id: "pi_1", ...task });
  const f = fakeStripe();
  return { db, ...f, deps: { db, stripe: f.stripe, now } };
}

Deno.test("provider backs out: task public again, hold cancelled", async () => {
  const { db, calls, deps } = setup();
  assertEquals(await cancelAccepted("p1", { taskId: "t1" }, deps), { status: "open" });
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.provider_id, t.payment_intent_id], ["open", null, null]);
  assertEquals(calls.filter((c) => c.method === "paymentIntents.cancel").map((c) => c.args[0]), ["pi_1"]);
  assertEquals(db.backouts, [{ taskId: "t1", providerId: "p1" }]);
});

Deno.test("client cancels 24h before: cancelled, hold cancelled", async () => {
  const { db, count, deps } = setup();
  assertEquals(await cancelAccepted("client", { taskId: "t1" }, deps), { status: "cancelled" });
  assertEquals(db.tasks.get("t1")!.status, "cancelled");
  assertEquals(count("paymentIntents.cancel"), 1);
  assertEquals(db.backouts, []);
});

Deno.test("client under 12h: refused, nothing touched", async () => {
  const { db, count, deps } = setup({ scheduled_at: "2026-12-11T20:00:00.000Z" });
  const e = await assertRejects(() => cancelAccepted("client", { taskId: "t1" }, deps), HttpError);
  assertEquals(e.status, 409);
  assertEquals([db.tasks.get("t1")!.status, count("paymentIntents.cancel")], ["accepted", 0]);
});

Deno.test("a stranger or a done task cannot be cancelled", async () => {
  const { deps } = setup();
  assertEquals((await assertRejects(() => cancelAccepted("x", { taskId: "t1" }, deps), HttpError)).status, 403);
  const done = setup({ status: "done" });
  assertEquals((await assertRejects(() => cancelAccepted("p1", { taskId: "t1" }, done.deps), HttpError)).status, 409);
  assertEquals(done.count("paymentIntents.cancel"), 0);
});

Deno.test("after check-in nobody cancels here", async () => {
  const { count, deps } = setup({ checked_in_at: "2026-12-11T11:00:00.000Z" });
  assertEquals((await assertRejects(() => cancelAccepted("p1", { taskId: "t1" }, deps), HttpError)).status, 409);
  assertEquals(count("paymentIntents.cancel"), 0);
});

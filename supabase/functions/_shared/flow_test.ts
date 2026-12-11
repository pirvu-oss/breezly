// Whole money flow on fakes: post -> accept (hold) -> done (capture) -> confirm (transfers).
import { assertEquals } from "jsr:@std/assert@1";
import { acceptTask } from "../accept-task/handler.ts";
import { confirmDelivery } from "../confirm-delivery/handler.ts";
import { markDone } from "../mark-done/handler.ts";
import { FakeRepo } from "./fake.ts";
import { fakeStripe } from "./fake_stripe.ts";

Deno.test("every ban is accounted for: capture = fee + receipt_transfer + labor_transfer", async () => {
  const db = new FakeRepo();
  db.addProfile({ id: "client", stripe_customer_id: "cus_c", default_payment_method: "pm_c" });
  db.addProfile({ id: "p1", id_verified: true, payouts_enabled: true, stripe_account_id: "acct_1" });
  db.addTask({ id: "t1", category_id: "shopping", labor_bani: 3000, budget_bani: 20000 });
  const { stripe } = fakeStripe();
  const deps = { db, stripe, now: () => new Date("2026-12-11T12:00:00Z") };

  await acceptTask("p1", { taskId: "t1" }, deps);
  await markDone("p1", { taskId: "t1", receiptBani: 18750, receiptPath: "t1/bon.jpg" }, deps);
  await confirmDelivery("client", { taskId: "t1" }, deps);

  const sum = (k: string) => db.ledger.filter((l) => l.kind === k).reduce((s, l) => s + l.amount_bani, 0);
  assertEquals([sum("hold"), sum("capture"), sum("fee"), sum("receipt_transfer"), sum("labor_transfer")], [23240, 21990, 240, 18750, 3000]);
  assertEquals(sum("capture"), sum("fee") + sum("receipt_transfer") + sum("labor_transfer"));
  assertEquals(db.tasks.get("t1")!.status, "paid_out");
});

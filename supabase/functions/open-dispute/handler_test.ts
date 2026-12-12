import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { FakeRepo } from "../_shared/fake.ts";
import { HttpError } from "../_shared/http.ts";
import { openDispute } from "./handler.ts";

const now = () => new Date("2026-12-12T15:00:00Z");
function setup() {
  const db = new FakeRepo();
  db.addTask({ id: "t1", status: "done", provider_id: "p1", done_at: "2026-12-12T10:00:00Z" });
  return { db, deps: { db, now } };
}
const text = "Dulapul s-a dărâmat după o oră.";

Deno.test("dispute with photos stops the payout and keeps the photos", async () => {
  const { db, deps } = setup();
  await openDispute("client", { taskId: "t1", text, photoPaths: ["t1/a.jpg", "t1/b.jpg"] }, deps);
  const t = db.tasks.get("t1")!;
  assertEquals([t.status, t.dispute_text, t.dispute_photos], ["disputed", text, ["t1/a.jpg", "t1/b.jpg"]]);
});

Deno.test("more than 3 photos, or a photo from another task -> 400", async () => {
  const { db, deps } = setup();
  for (const photoPaths of [["t1/1", "t1/2", "t1/3", "t1/4"], ["t2/a.jpg"]]) {
    const e = await assertRejects(() => openDispute("client", { taskId: "t1", text, photoPaths }, deps), HttpError);
    assertEquals(e.status, 400);
  }
  assertEquals(db.tasks.get("t1")!.status, "done");
});

Deno.test("only the client, only within 48h", async () => {
  const { deps } = setup();
  assertEquals((await assertRejects(() => openDispute("p1", { taskId: "t1", text }, deps), HttpError)).status, 403);
  const late = { ...deps, now: () => new Date("2026-12-14T11:00:00Z") };
  assertEquals((await assertRejects(() => openDispute("client", { taskId: "t1", text }, late), HttpError)).status, 409);
});

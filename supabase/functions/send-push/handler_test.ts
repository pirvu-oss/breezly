import { assertEquals } from "jsr:@std/assert@1";
import { type ExpoMessage, type ExpoTicket, type Notification, type PushRepo, sendPush } from "./handler.ts";

class FakePushRepo implements PushRepo {
  rows: (Notification & { sent: boolean })[] = [];
  tokens = new Map<string, string>(); // token -> user
  claimUnsent(limit: number) {
    const out = this.rows.filter((r) => !r.sent).slice(0, limit);
    out.forEach((r) => (r.sent = true));
    return Promise.resolve(out.map(({ sent: _s, ...r }) => r));
  }
  tokensFor(userIds: string[]) {
    return Promise.resolve([...this.tokens].filter(([, u]) => userIds.includes(u)).map(([token, user_id]) => ({ token, user_id })));
  }
  deleteTokens(tokens: string[]) {
    tokens.forEach((t) => this.tokens.delete(t));
    return Promise.resolve();
  }
}

const row = (id: number, user_id: string): Notification & { sent: boolean } =>
  ({ id, user_id, title: "Task acceptat", body: "Ion I. vine.", data: { url: "/task/1" }, sent: false });

function setup() {
  const db = new FakePushRepo();
  const batches: ExpoMessage[][] = [];
  let tickets: (msgs: ExpoMessage[]) => ExpoTicket[] = (m) => m.map(() => ({ status: "ok" }));
  const send = (msgs: ExpoMessage[]) => { batches.push(msgs); return Promise.resolve(tickets(msgs)); };
  return { db, batches, send, setTickets: (f: typeof tickets) => (tickets = f) };
}

Deno.test("one row, two phones → two Expo messages with title and data", async () => {
  const { db, batches, send } = setup();
  db.rows.push(row(1, "a"));
  db.tokens.set("ExponentPushToken[1]", "a").set("ExponentPushToken[2]", "a").set("ExponentPushToken[3]", "b");
  assertEquals(await sendPush({ db, send }), { sent: 2 });
  assertEquals(batches[0], [
    { to: "ExponentPushToken[1]", title: "Task acceptat", body: "Ion I. vine.", data: { url: "/task/1" }, sound: "default" },
    { to: "ExponentPushToken[2]", title: "Task acceptat", body: "Ion I. vine.", data: { url: "/task/1" }, sound: "default" },
  ]);
});

Deno.test("second run sends nothing again", async () => {
  const { db, batches, send } = setup();
  db.rows.push(row(1, "a"));
  db.tokens.set("ExponentPushToken[1]", "a");
  await sendPush({ db, send });
  assertEquals(await sendPush({ db, send }), { sent: 0 });
  assertEquals(batches.length, 1);
});

Deno.test("dead phone token is removed", async () => {
  const { db, send, setTickets } = setup();
  db.rows.push(row(1, "a"));
  db.tokens.set("ExponentPushToken[dead]", "a").set("ExponentPushToken[ok]", "a");
  setTickets((m) => m.map((x) => x.to.includes("dead")
    ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" }));
  await sendPush({ db, send });
  assertEquals([...db.tokens.keys()], ["ExponentPushToken[ok]"]);
});

Deno.test("user without a phone token: row is consumed, nothing sent", async () => {
  const { db, batches, send } = setup();
  db.rows.push(row(1, "nobody"));
  assertEquals(await sendPush({ db, send }), { sent: 0 });
  assertEquals(batches.length, 0);
  assertEquals(db.rows[0].sent, true);
});

Deno.test("Expo gets at most 100 messages per request", async () => {
  const { db, batches, send } = setup();
  for (let i = 0; i < 150; i++) { db.rows.push(row(i, "u" + i)); db.tokens.set(`ExponentPushToken[${i}]`, "u" + i); }
  assertEquals(await sendPush({ db, send }), { sent: 150 });
  assertEquals(batches.map((b) => b.length), [100, 50]);
});

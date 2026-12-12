import { adminDb } from "../_shared/db.ts";
import { json } from "../_shared/http.ts";
import { expoSend, type Notification, type PushRepo, sendPush } from "./handler.ts";

const db = adminDb();
const repo: PushRepo = {
  async claimUnsent(limit) {
    const { data, error } = await db.rpc("claim_notifications", { p_limit: limit });
    if (error) throw new Error(`db: ${JSON.stringify(error)}`);
    return data as Notification[];
  },
  async tokensFor(userIds) {
    const { data, error } = await db.from("push_tokens").select("token,user_id").in("user_id", userIds);
    if (error) throw new Error(`db: ${JSON.stringify(error)}`);
    return data;
  },
  async deleteTokens(tokens) {
    const { error } = await db.from("push_tokens").delete().in("token", tokens);
    if (error) throw new Error(`db: ${JSON.stringify(error)}`);
  },
};
const secret = Deno.env.get("CRON_SECRET");

// Called by pg_net / pg_cron only, with our own secret (the anon key is a valid JWT too).
Deno.serve(async (req) => {
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "forbidden" }, 403);
  try {
    return json(await sendPush({ db: repo, send: expoSend }));
  } catch (e) {
    console.error(e);
    return json({ error: "send failed" }, 500);
  }
});

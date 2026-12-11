import { SupabaseRepo } from "../_shared/db.ts";
import { json } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { releaseDue } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe(), now: () => new Date() };
const secret = Deno.env.get("CRON_SECRET");

// Called by pg_cron only. The anon key is a valid JWT too, so require our own secret.
Deno.serve(async (req) => {
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "forbidden" }, 403);
  return json(await releaseDue(deps));
});

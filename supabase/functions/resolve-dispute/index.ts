import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed, str } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { type Outcome, resolveDispute } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe(), now: () => new Date() };
serveAuthed((userId, body) =>
  resolveDispute(userId, {
    taskId: str(body, "taskId"), outcome: str(body, "outcome") as Outcome, note: str(body, "note"),
    refundBani: typeof body.refundBani === "number" ? body.refundBani : undefined,
  }, deps));

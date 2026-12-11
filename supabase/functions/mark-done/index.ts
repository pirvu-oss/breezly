import { SupabaseRepo } from "../_shared/db.ts";
import { HttpError, serveAuthed, str } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { markDone } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe(), now: () => new Date() };
serveAuthed((userId, b) => {
  if (b.receiptBani !== undefined && typeof b.receiptBani !== "number") throw new HttpError(400, "Suma de pe bon nu este validă.");
  if (b.receiptPath !== undefined && typeof b.receiptPath !== "string") throw new HttpError(400, "Poza bonului lipsește.");
  return markDone(userId, {
    taskId: str(b, "taskId"), receiptBani: b.receiptBani as number | undefined, receiptPath: b.receiptPath as string | undefined,
  }, deps);
});

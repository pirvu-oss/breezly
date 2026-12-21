import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed, str } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { cancelAccepted } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe(), now: () => new Date() };
serveAuthed((userId, body) => cancelAccepted(userId, { taskId: str(body, "taskId") }, deps));

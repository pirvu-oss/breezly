import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed, str } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { confirmDelivery } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe(), now: () => new Date() };
serveAuthed((userId, body) => confirmDelivery(userId, { taskId: str(body, "taskId") }, deps));

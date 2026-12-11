import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed, str } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { confirmHold } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe() };
serveAuthed((userId, body) => confirmHold(userId, { taskId: str(body, "taskId") }, deps));

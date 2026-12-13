import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { wallet } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe() };
serveAuthed((userId, body) => wallet(userId, body, deps));

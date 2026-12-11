import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { setupCard } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe() };
serveAuthed((userId) => setupCard(userId, deps));

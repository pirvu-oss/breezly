import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed } from "../_shared/http.ts";
import { getStripe } from "../_shared/stripe.ts";
import { onboard } from "./handler.ts";

const deps = { db: new SupabaseRepo(), stripe: getStripe(), returnUrl: Deno.env.get("ONBOARD_RETURN_URL") || undefined };
serveAuthed((userId) => onboard(userId, deps));

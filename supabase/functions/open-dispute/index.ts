import { SupabaseRepo } from "../_shared/db.ts";
import { serveAuthed, str } from "../_shared/http.ts";
import { openDispute } from "./handler.ts";

const deps = { db: new SupabaseRepo(), now: () => new Date() };
serveAuthed((userId, body) => openDispute(userId, {
  taskId: str(body, "taskId"), text: str(body, "text"),
  photoPaths: Array.isArray(body.photoPaths) ? body.photoPaths as string[] : [],
}, deps));

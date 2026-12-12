import { loadTask } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import { LABOR_DELAY_MS } from "../_shared/payouts.ts";
import type { Repo } from "../_shared/types.ts";

/** Stops the labour payout; the admin settles it with resolve-dispute. Photos are in disputes/<task_id>/. */
export async function openDispute(
  userId: string, { taskId, text, photoPaths = [] }: { taskId: string; text: string; photoPaths?: string[] },
  { db, now }: { db: Repo; now: () => Date },
) {
  const t = await loadTask(db, taskId);
  if (t.client_id !== userId) throw new HttpError(403, "Doar clientul poate deschide o reclamație.");
  const body = text.trim();
  if (body.length < 10 || body.length > 2000) throw new HttpError(400, "Descrie problema în 10–2000 de caractere.");
  if (photoPaths.length > 3 || photoPaths.some((p) => typeof p !== "string" || !p.startsWith(`${t.id}/`))) {
    throw new HttpError(400, "Poți atașa cel mult 3 poze.");
  }
  if (t.status !== "done" || now().getTime() - Date.parse(t.done_at!) > LABOR_DELAY_MS) {
    throw new HttpError(409, "Reclamația se poate deschide doar în 48h de la „gata”.");
  }
  const r = await db.updateTask(t.id, { status: "disputed", dispute_text: body, dispute_photos: photoPaths }, ["done"]);
  if (!r) throw new HttpError(409, "Task-ul s-a schimbat între timp. Reîncarcă.");
  return { status: "disputed" as const };
}

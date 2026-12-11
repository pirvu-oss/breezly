import { loadTask } from "../_shared/hold.ts";
import { HttpError } from "../_shared/http.ts";
import { type PayDeps, releaseLabor, releaseReceipt } from "../_shared/payouts.ts";

/** Client says "Am primit": receipt and labour go to the provider now instead of after 48h. */
export async function confirmDelivery(userId: string, { taskId }: { taskId: string }, d: PayDeps) {
  const t = await loadTask(d.db, taskId);
  if (t.client_id !== userId) throw new HttpError(403, "Doar clientul poate confirma.");
  if (t.status === "paid_out") return { status: "paid_out" as const };
  if (t.status !== "done") throw new HttpError(409, "Task-ul nu e încă gata.");
  try {
    await releaseReceipt(t, d);
    await releaseLabor(t, d);
  } catch (e) {
    console.error("confirm-delivery", taskId, e);
    throw new HttpError(502, "Am primit confirmarea. Plata către prestator se reîncearcă automat.");
  }
  return { status: "paid_out" as const };
}

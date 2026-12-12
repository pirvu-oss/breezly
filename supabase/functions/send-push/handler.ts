// Drains the notifications outbox to the Expo Push API.
export type Notification = { id: number; user_id: string; title: string; body: string; data: Record<string, unknown> };
export type ExpoMessage = { to: string; title: string; body: string; data: Record<string, unknown>; sound: "default" };
export type ExpoTicket = { status: "ok" | "error"; details?: { error?: string } };

export interface PushRepo {
  /** Marks rows sent and returns them in one statement, so two runs never send the same row. */
  claimUnsent(limit: number): Promise<Notification[]>;
  tokensFor(userIds: string[]): Promise<{ token: string; user_id: string }[]>;
  deleteTokens(tokens: string[]): Promise<void>;
}

export type PushDeps = { db: PushRepo; send: (msgs: ExpoMessage[]) => Promise<ExpoTicket[]> };

const EXPO_BATCH = 100; // Expo's per-request limit

// shortcut: at-most-once delivery (rows are marked sent before the Expo call); fine for beta, add retries if pushes go missing.
export async function sendPush({ db, send }: PushDeps): Promise<{ sent: number }> {
  const rows = await db.claimUnsent(500);
  if (!rows.length) return { sent: 0 };
  const tokens = await db.tokensFor([...new Set(rows.map((r) => r.user_id))]);
  const msgs: ExpoMessage[] = rows.flatMap((r) =>
    tokens.filter((t) => t.user_id === r.user_id)
      .map((t) => ({ to: t.token, title: r.title, body: r.body, data: r.data, sound: "default" as const }))
  );
  const dead: string[] = [];
  for (let i = 0; i < msgs.length; i += EXPO_BATCH) {
    const batch = msgs.slice(i, i + EXPO_BATCH);
    const tickets = await send(batch);
    tickets.forEach((t, j) => { if (t.details?.error === "DeviceNotRegistered") dead.push(batch[j].to); });
  }
  if (dead.length) await db.deleteTokens(dead);
  return { sent: msgs.length };
}

/** Real sender: https://docs.expo.dev/push-notifications/sending-notifications/ */
export async function expoSend(msgs: ExpoMessage[]): Promise<ExpoTicket[]> {
  const token = Deno.env.get("EXPO_ACCESS_TOKEN"); // optional, only if "enhanced push security" is on
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(msgs),
  });
  if (!res.ok) throw new Error(`expo push ${res.status}: ${await res.text()}`);
  return (await res.json()).data as ExpoTicket[];
}

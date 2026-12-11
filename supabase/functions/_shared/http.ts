import { adminDb } from "./db.ts";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Wraps an authenticated JSON endpoint: resolves the caller's user id, maps HttpError to its status. */
export function serveAuthed(fn: (userId: string, body: Record<string, unknown>) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      const token = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      const { data, error } = await adminDb().auth.getUser(token);
      if (error || !data.user) throw new HttpError(401, "Trebuie să fii autentificat.");
      const body = req.headers.get("content-type")?.includes("json") ? await req.json().catch(() => ({})) : {};
      return json(await fn(data.user.id, body ?? {}));
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "A apărut o eroare. Încearcă din nou." }, 500);
    }
  });
}

/** Reads a required string field from a JSON body. */
export function str(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  if (typeof v !== "string" || !v) throw new HttpError(400, `Lipsește ${key}`);
  return v;
}

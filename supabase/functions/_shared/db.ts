import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { LedgerEntry, Profile, Repo, Task, TaskStatus } from "./types.ts";

/** Service-role client: bypasses RLS. Only ever used inside Edge Functions. */
export function adminDb(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw new Error(`db: ${JSON.stringify(error)}`);
  return data;
}

export class SupabaseRepo implements Repo {
  constructor(private db: SupabaseClient = adminDb()) {}

  async getProfile(id: string) {
    return check(await this.db.from("profiles").select("*").eq("id", id).maybeSingle()) as Profile | null;
  }
  async updateProfile(id: string, patch: Partial<Profile>) {
    check(await this.db.from("profiles").update(patch).eq("id", id));
  }
  async updateProfileByAccount(accountId: string, patch: Partial<Profile>) {
    check(await this.db.from("profiles").update(patch).eq("stripe_account_id", accountId));
  }
  async updateProfileByCustomer(customerId: string, patch: Partial<Profile>) {
    check(await this.db.from("profiles").update(patch).eq("stripe_customer_id", customerId));
  }
  async getTaxInfo(userId: string) {
    return check(await this.db.from("provider_tax_info").select("*").eq("user_id", userId).maybeSingle());
  }
  async getCategory(id: string) {
    return check(await this.db.from("categories").select("*").eq("id", id).maybeSingle());
  }
  async getTask(id: string) {
    return check(await this.db.from("tasks").select("*").eq("id", id).maybeSingle()) as Task | null;
  }
  async updateTask(id: string, patch: Partial<Task>, from: TaskStatus[]) {
    return check(
      await this.db.from("tasks").update(patch).eq("id", id).in("status", from).select("*").maybeSingle(),
    ) as Task | null;
  }
  async listTasks(status: TaskStatus[]) {
    return check(await this.db.from("tasks").select("*").in("status", status).limit(500)) as Task[];
  }
  async addLedger(e: LedgerEntry) {
    check(await this.db.from("ledger_entries").upsert(e, { onConflict: "kind,stripe_object_id", ignoreDuplicates: true }));
  }
  async addBackout(taskId: string, providerId: string) {
    check(await this.db.from("provider_backouts").insert({ task_id: taskId, provider_id: providerId }));
  }
}

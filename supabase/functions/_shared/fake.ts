// In-memory Repo for tests. Same contract as SupabaseRepo.
import type { Category, LedgerEntry, Profile, Repo, TaxInfo, Task, TaskStatus } from "./types.ts";

export class FakeRepo implements Repo {
  profiles = new Map<string, Profile>();
  tax = new Map<string, TaxInfo>();
  tasks = new Map<string, Task>();
  ledger: LedgerEntry[] = [];
  backouts: { taskId: string; providerId: string }[] = [];
  categories = new Map<string, Category>([
    ["shopping", { id: "shopping", name_ro: "Cumpărături & Comisioane", requires_receipt: true }],
    ["assembly", { id: "assembly", name_ro: "Montaj & Mici reparații", requires_receipt: false }],
  ]);

  addProfile(p: Partial<Profile> & { id: string }) {
    this.profiles.set(p.id, {
      is_provider: false, is_admin: false, id_verified: false, stripe_account_id: null, payouts_enabled: false,
      stripe_customer_id: null, default_payment_method: null, banned_at: null, ...p,
    });
  }
  addTask(t: Partial<Task> & { id: string }) {
    const labor = t.labor_bani ?? 3000;
    this.tasks.set(t.id, {
      client_id: "client", provider_id: null, category_id: "assembly", labor_bani: labor, budget_bani: 0,
      fee_bani: Math.round(labor * 8 / 100), receipt_bani: null, receipt_path: null, status: "open",
      payment_intent_id: null, charge_id: null, dispute_text: null, accepted_at: null, done_at: null,
      receipt_released_at: null, labor_released_at: null, dispute_photos: [], dispute_resolution: null,
      dispute_refund_bani: null, dispute_note: null, dispute_resolved_at: null, requested_provider_id: null,
      scheduled_at: "2026-12-12T12:00:00.000Z", created_at: "2026-12-11T00:00:00.000Z", ...t,
    });
  }

  getProfile(id: string) { return Promise.resolve(this.profiles.get(id) ?? null); }
  updateProfile(id: string, patch: Partial<Profile>) {
    const p = this.profiles.get(id);
    if (p) Object.assign(p, patch);
    return Promise.resolve();
  }
  updateProfileByAccount(accountId: string, patch: Partial<Profile>) {
    for (const p of this.profiles.values()) if (p.stripe_account_id === accountId) Object.assign(p, patch);
    return Promise.resolve();
  }
  updateProfileByCustomer(customerId: string, patch: Partial<Profile>) {
    for (const p of this.profiles.values()) if (p.stripe_customer_id === customerId) Object.assign(p, patch);
    return Promise.resolve();
  }
  getTaxInfo(userId: string) { return Promise.resolve(this.tax.get(userId) ?? null); }
  getCategory(id: string) { return Promise.resolve(this.categories.get(id) ?? null); }
  getTask(id: string) { const t = this.tasks.get(id); return Promise.resolve(t ? { ...t } : null); }
  updateTask(id: string, patch: Partial<Task>, from: TaskStatus[]) {
    const t = this.tasks.get(id);
    if (!t || !from.includes(t.status)) return Promise.resolve(null);
    Object.assign(t, patch);
    return Promise.resolve({ ...t });
  }
  listTasks(status: TaskStatus[]) {
    return Promise.resolve([...this.tasks.values()].filter((t) => status.includes(t.status)).map((t) => ({ ...t })));
  }
  addLedger(e: LedgerEntry) {
    if (!this.ledger.some((l) => l.kind === e.kind && l.stripe_object_id === e.stripe_object_id)) this.ledger.push(e);
    return Promise.resolve();
  }
  addBackout(taskId: string, providerId: string) {
    this.backouts.push({ taskId, providerId });
    return Promise.resolve();
  }
}

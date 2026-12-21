export type TaskStatus =
  | "open" | "needs_client_auth" | "accepted" | "done" | "paid_out" | "disputed" | "cancelled" | "expired" | "refunded";

export type Profile = {
  id: string;
  is_provider: boolean;
  is_admin: boolean;
  id_verified: boolean;
  stripe_account_id: string | null;
  payouts_enabled: boolean;
  stripe_customer_id: string | null;
  default_payment_method: string | null;
  banned_at: string | null;
};

export type TaxInfo = { user_id: string; legal_name: string; cnp: string; address: string; birth_date: string };

export type Category = { id: string; name_ro: string; requires_receipt: boolean };

export type Task = {
  id: string;
  client_id: string;
  provider_id: string | null;
  category_id: string;
  labor_bani: number;
  budget_bani: number;
  fee_bani: number;
  receipt_bani: number | null;
  receipt_path: string | null;
  status: TaskStatus;
  payment_intent_id: string | null;
  charge_id: string | null;
  dispute_text: string | null;
  accepted_at: string | null;
  done_at: string | null;
  receipt_released_at: string | null;
  labor_released_at: string | null;
  dispute_photos: string[];
  dispute_resolution: "pay" | "partial" | "refund" | null;
  dispute_refund_bani: number | null;
  dispute_note: string | null;
  dispute_resolved_at: string | null;
  requested_provider_id: string | null;
  scheduled_at: string;
  checked_in_at?: string | null;
  created_at: string;
};

export type LedgerKind = "hold" | "capture" | "fee" | "receipt_transfer" | "labor_transfer" | "refund";
export type LedgerEntry = { task_id: string; kind: LedgerKind; amount_bani: number; stripe_object_id: string };

/** Narrow data access used by every handler; Supabase in prod (db.ts), in-memory in tests (fake.ts). */
export interface Repo {
  getProfile(id: string): Promise<Profile | null>;
  updateProfile(id: string, patch: Partial<Profile>): Promise<void>;
  updateProfileByAccount(accountId: string, patch: Partial<Profile>): Promise<void>;
  updateProfileByCustomer(customerId: string, patch: Partial<Profile>): Promise<void>;
  getTaxInfo(userId: string): Promise<TaxInfo | null>;
  getCategory(id: string): Promise<Category | null>;
  getTask(id: string): Promise<Task | null>;
  /** Single conditional UPDATE: applies only while status is one of `from`. Returns the new row, or null if it did not apply. */
  updateTask(id: string, patch: Partial<Task>, from: TaskStatus[]): Promise<Task | null>;
  listTasks(status: TaskStatus[]): Promise<Task[]>;
  /** Idempotent: a duplicate (kind, stripe_object_id) is ignored. */
  addLedger(e: LedgerEntry): Promise<void>;
  /** A provider gave back a task they had accepted (Termeni 11.5: backouts are noted on the profile). */
  addBackout(taskId: string, providerId: string): Promise<void>;
}

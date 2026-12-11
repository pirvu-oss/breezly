# Beezly v1 — Plan 1: fundația și fluxul de bani

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un client din Sector 3 postează un task, un prestator verificat îl acceptă, banii se blochează pe card, se încasează la „gata” și ajung la prestator (bonul instant la confirmare, manopera după 48h), totul în Stripe Test mode, cu fiecare ban înregistrat.

**Architecture:** Monorepo: aplicație Expo (React Native, TypeScript, expo-router) în `app/`, backend Supabase în `supabase/` (Postgres cu RLS + Edge Functions Deno). Toată logica de bani stă într-un singur modul pur, `supabase/functions/_shared/money.ts`, folosit și de funcții și de aplicație. Stripe e apelat doar din Edge Functions, printr-un client injectabil, ca să poată fi testat fără rețea.

**Tech Stack:** Expo SDK (latest), expo-router, @supabase/supabase-js, @stripe/stripe-react-native (PaymentSheet), Supabase CLI, Deno, stripe (npm, în Deno), pgTAP.

**Spec:** `/mnt/project-files/docs/2026-12-11-beezly-v1-design.md` (aprobat 11.12.2026). Citește-l înainte de orice task.

## De ce mai multe planuri
Spec-ul are subsisteme independente. Planul acesta face doar miezul (bani + conturi). Urmează, fiecare cu planul lui:
- **Plan 2 – Încredere:** profil public, recenzii, chat pe task, notificări push, insigne, cazier opțional, SOS, „Distribuie task-ul”, check-in/out cu poză.
- **Plan 3 – Operare:** reclamații și panoul admin, anulări (regulile de 12h / 30%), export DAC7 CSV, GDPR (export/ștergere cont, termeni).
- **Plan 4 – Miere:** câștig, niveluri, reducere din comision, boost.
- **Plan 5 – UI Fagure complet:** ecranul Acasă și restul ecranelor la nivelul canvas-ului.

## Global Constraints
- Toate sumele sunt **întregi în bani** (1 leu = 100 bani), coloane `*_bani integer`. Niciodată float.
- Comision: **8% din manoperă**, rotunjit la cel mai apropiat ban (`Math.round(labor * 8 / 100)`), plătit de client. Niciodată pe bon.
- Manoperă minimă **2000 bani (20 lei)**. Buget cumpărături ≤ **30000 bani (300 lei)**; bon ≤ buget.
- Programare: `scheduled_at` între acum și **acum + 5 zile**.
- Zonă: doar `sector = 'S3'` (București). Fără selector de oraș.
- Monedă Stripe: `ron`. Doar chei de **test** (`sk_test_…`); funcțiile refuză să pornească dacă cheia nu începe cu `sk_test_`.
- Model Stripe: **separate charges and transfers**, `capture_method: 'manual'`, transferuri cu `source_transaction` = charge-ul task-ului.
- Prestatorii: cont **Express**, țara `RO`, capabilitate `transfers`.
- Aplicația e în **română**. Culori din spec: crem `#FFF6E2`, cerneală `#221C14`, miere `#FFC933`, font Plus Jakarta Sans.
- Date în regiunea UE a Supabase. Datele fiscale (CNP etc.) le vede doar proprietarul și adminul.

## Review Focus
1. **Doi prestatori apasă „Accept” în aceeași secundă** → exact unul primește task-ul, celălalt vede „Task-ul a fost luat”. (Task 7)
2. **Webhook sau cron rulat de două ori** → niciun transfer dublu. (Task 9)
3. **Bon mai mare decât bugetul sau peste 300 lei** → refuzat cu mesaj clar, nimic încasat. (Task 8)
4. **Cardul cere 3D Secure la acceptare** → task-ul intră în `needs_client_auth`, clientul e rugat să confirme; dacă nu confirmă în 2h, task-ul redevine `open`. (Task 7, Task 9)
5. **Prestatorul nu mai are plățile active când vine transferul** → transferul eșuează, rămâne în coadă și se reîncearcă, banii nu se pierd. (Task 9)

---

### Task 1: Repo, schelet și modulul de bani

**Files:**
- Create: `app/` (via `npx create-expo-app@latest app -t tabs`), `supabase/` (via `supabase init`)
- Create: `supabase/functions/_shared/money.ts`
- Test: `supabase/functions/_shared/money_test.ts`
- Modify: `app/metro.config.js` (watchFolders include `../supabase/functions/_shared`)

**Interfaces:**
- Produces:
  - `feeFor(laborBani: number): number`
  - `holdAmount(t: { laborBani: number; budgetBani: number }): number` = labor + fee + budget
  - `captureAmount(t: { laborBani: number; receiptBani: number }): number` = labor + fee + receipt
  - `validateTask(t: { laborBani: number; budgetBani: number; categoryRequiresReceipt: boolean; scheduledAt: Date; now: Date }): string | null` (null = ok, altfel mesaj în română)
  - `validateReceipt(receiptBani: number, budgetBani: number): string | null`
  - constante `MIN_LABOR_BANI = 2000`, `MAX_BUDGET_BANI = 30000`, `MAX_LEAD_MS = 5 * 24 * 3600 * 1000`

- [ ] **Step 1: Write the failing tests**
```ts
Deno.test("fee is 8% of labour, rounded", () => {
  assertEquals(feeFor(3000), 240);
  assertEquals(feeFor(2050), 164);
});
Deno.test("hold = labour + fee + budget", () => assertEquals(holdAmount({ laborBani: 3000, budgetBani: 20000 }), 23240));
Deno.test("capture uses receipt, fee never on receipt", () => assertEquals(captureAmount({ laborBani: 3000, receiptBani: 18750 }), 21990));
Deno.test("labour under 20 lei rejected", () => assert(validateTask({ laborBani: 1999, budgetBani: 0, categoryRequiresReceipt: false, scheduledAt: now, now }) !== null));
Deno.test("budget over 300 lei rejected", () => assert(validateTask({ laborBani: 3000, budgetBani: 30001, categoryRequiresReceipt: true, scheduledAt: now, now }) !== null));
Deno.test("budget on non-shopping category rejected", () => assert(validateTask({ laborBani: 3000, budgetBani: 100, categoryRequiresReceipt: false, scheduledAt: now, now }) !== null));
Deno.test("more than 5 days ahead rejected", () => assert(validateTask({ laborBani: 3000, budgetBani: 0, categoryRequiresReceipt: false, scheduledAt: new Date(now.getTime() + MAX_LEAD_MS + 60000), now }) !== null));
Deno.test("in the past rejected", () => assert(validateTask({ ..., scheduledAt: new Date(now.getTime() - 60000), now }) !== null));
Deno.test("receipt over budget rejected", () => assert(validateReceipt(20001, 20000) !== null));
Deno.test("non-integer amounts rejected", () => assert(validateTask({ laborBani: 3000.5, ... }) !== null));
```
- [ ] **Step 2:** `cd supabase/functions/_shared && deno test` → FAIL (module missing)
- [ ] **Step 3:** Implement `money.ts` with the signatures above. No dependencies.
- [ ] **Step 4:** `deno test` → all PASS
- [ ] **Step 5:** `git init`, `.gitignore` (node_modules, .env*, supabase/.temp), commit `feat: scaffold app and money module`

### Task 2: Baza de date, RLS și categoriile

**Files:**
- Create: `supabase/migrations/20261211000001_core.sql`, `supabase/seed.sql`
- Test: `supabase/tests/rls_test.sql` (pgTAP)

**Interfaces:**
- Produces tables:
  - `profiles(id uuid pk references auth.users, full_name text, phone text, is_provider bool default false, is_admin bool default false, id_verified bool default false, stripe_account_id text, payouts_enabled bool default false, stripe_customer_id text, default_payment_method text, created_at timestamptz default now())` — row created by trigger on `auth.users` insert.
  - `provider_tax_info(user_id uuid pk references profiles, legal_name text not null, cnp text not null check (cnp ~ '^[1-9][0-9]{12}$'), address text not null, birth_date date not null)`
  - `categories(id text pk, name_ro text, requires_receipt bool, active bool)` seeded: `shopping` „Cumpărături & Comisioane” (true), `assembly` „Montaj & Mici reparații”, `cleaning` „Curățenie & Ajutor în casă”, `pets` „Plimbări animale & Pet care”.
  - `task_status` enum: `open, needs_client_auth, accepted, done, paid_out, disputed, cancelled, expired`
  - `tasks(id uuid pk default gen_random_uuid(), client_id, provider_id null, category_id, description text not null, address text not null, sector text not null default 'S3' check (sector = 'S3'), scheduled_at timestamptz, labor_bani int check (labor_bani >= 2000), budget_bani int default 0 check (budget_bani between 0 and 30000), fee_bani int not null, receipt_bani int null, receipt_path text null, status task_status default 'open', payment_intent_id text, charge_id text, accepted_at, done_at, receipt_released_at, labor_released_at timestamptz, created_at)`
  - `ledger_entries(id bigserial, task_id uuid, kind text check (kind in ('hold','capture','fee','receipt_transfer','labor_transfer','refund')), amount_bani int, stripe_object_id text unique, created_at)`
- RLS: client sees own tasks; providers with `id_verified and payouts_enabled` see `open` tasks; assigned provider sees its tasks; `provider_tax_info` only owner + admin; `ledger_entries` only admin + task parties (select); **all status/money columns are written only by Edge Functions (service role)**. Clients may insert tasks only with `status='open'`, `provider_id is null`, and `fee_bani` equal to `round(labor_bani*0.08)` (check via trigger).
- Storage bucket `receipts` (private): only the task's provider may upload to `receipts/<task_id>/*`; client, provider, admin may read.

- [ ] **Step 1: Write pgTAP tests**: client A cannot select client B's tasks; unverified provider sees no open tasks; verified provider sees open tasks; client cannot update `status`; client insert with wrong `fee_bani` fails; another user cannot read `provider_tax_info`.
- [ ] **Step 2:** `supabase start && supabase test db` → FAIL
- [ ] **Step 3:** Write migration + seed.
- [ ] **Step 4:** `supabase db reset && supabase test db` → PASS
- [ ] **Step 5:** Commit `feat: core schema with RLS`

### Task 3: Shell-ul aplicației, login cu telefon, temă Fagure

**Files:**
- Create: `app/lib/supabase.ts`, `app/lib/theme.ts`, `app/app/(auth)/login.tsx`, `app/app/(tabs)/_layout.tsx`, `app/app/(tabs)/index.tsx`
- Test: `app/__tests__/login.test.tsx` (jest-expo + @testing-library/react-native)

**Interfaces:**
- Produces: `supabase` client (`app/lib/supabase.ts`), `theme` = `{ cream:'#FFF6E2', ink:'#221C14', honey:'#FFC933', muted:'#6B5A3E', radius:{card:24, pill:26} }`, `useSession(): Session | null`.
- Login: phone `+40…` → `supabase.auth.signInWithOtp({ phone })` → code → `verifyOtp`. Test mode uses Supabase test OTP numbers (config `auth.sms.test_otp`).
- Home tab: list from `tasks` (client: mine; provider: open in S3) with title, time, distance placeholder, price `labor_bani/100 + " lei"`.

- [ ] **Step 1:** Test: invalid phone (not `+40` + 9 digits) shows „Număr de telefon invalid” and does not call `signInWithOtp`.
- [ ] **Step 2:** `cd app && npx jest login` → FAIL
- [ ] **Step 3:** Implement screens with tab bar (Acasă, Caută, +, Mesaje, Profil — the last three can be empty placeholders).
- [ ] **Step 4:** Test PASS; `npx expo start` and log in with a test number on a simulator.
- [ ] **Step 5:** Commit `feat: app shell and phone login`

### Task 4: Clientul Stripe și webhook-ul

**Files:**
- Create: `supabase/functions/_shared/stripe.ts`, `supabase/functions/_shared/db.ts`, `supabase/functions/stripe-webhook/index.ts`, `supabase/functions/stripe-webhook/handler.ts`
- Test: `supabase/functions/stripe-webhook/handler_test.ts`

**Interfaces:**
- Produces: `getStripe(): Stripe` (throws if key not `sk_test_`), `adminDb()` (service-role supabase client), `handleEvent(event: Stripe.Event, db): Promise<void>`.
- Handles `account.updated` → `payouts_enabled = account.payouts_enabled`, `id_verified = account.payouts_enabled && account.requirements.currently_due.length === 0` on the profile with that `stripe_account_id`. Unknown events: ignore, return 200.
- `index.ts` verifies signature with `constructEventAsync` and `STRIPE_WEBHOOK_SECRET`; bad signature → 400.

- [ ] **Step 1:** Tests with fake db: `account.updated` with payouts enabled sets both flags; with `currently_due` non-empty leaves `id_verified` false; same event twice gives same result.
- [ ] **Step 2:** `deno test` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; then `stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook` and `stripe trigger account.updated` → 200.
- [ ] **Step 5:** Commit `feat: stripe client and webhook`

### Task 5: Devino prestator (date DAC7 + onboarding Stripe)

**Files:**
- Create: `supabase/functions/stripe-onboard/index.ts` (+ `handler.ts`, `handler_test.ts`), `app/app/provider/onboard.tsx`

**Interfaces:**
- Consumes: `getStripe`, `adminDb`, `provider_tax_info`.
- Produces: `POST /stripe-onboard` (auth required) → `{ url: string }`. Refuses with 400 „Completează întâi datele fiscale” if no `provider_tax_info` row. Creates Express account (`country:'RO'`, `capabilities.transfers.requested=true`, `business_type:'individual'`, prefilled name/birth date from tax info) only if `stripe_account_id` is null; sets `is_provider=true`; returns an Account Link (`type:'account_onboarding'`, return/refresh URLs = app deep link `beezly://provider/onboard`).
- Screen: form (nume legal, CNP, adresă, data nașterii) → upsert `provider_tax_info` → call function → open url with `expo-web-browser`. Shows status „Verificare în curs” / „Verificat” from `profiles`.
- **Beta (spec):** in Test mode Stripe checks no real ID; admin sets `id_verified=true` manually after video call (SQL or Plan 3 panel). The webhook must not overwrite a manual `true` with `false` in Test mode: guard with `BETA_MANUAL_ID=true` env.

- [ ] **Step 1:** Tests: no tax info → 400; second call reuses existing account (Stripe `accounts.create` called once); response has `url`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** PASS, then complete onboarding with Stripe test data on a simulator and see `payouts_enabled=true` arrive via webhook.
- [ ] **Step 5:** Commit `feat: provider onboarding`

### Task 6: Cardul clientului și postarea task-ului

**Files:**
- Create: `supabase/functions/setup-card/index.ts` (+ handler, test), `app/app/task/new.tsx`

**Interfaces:**
- Produces: `POST /setup-card` → `{ setupIntentClientSecret, ephemeralKey, customerId }`; creates Stripe Customer once (stored in `profiles.stripe_customer_id`); SetupIntent `usage:'off_session'`, `automatic_payment_methods.enabled=true`. Webhook (extend Task 4) `setup_intent.succeeded` → store `default_payment_method`.
- Screen (3 steps like mockup „Pasul 2 din 3”): category chips → description, când (max 5 zile), unde (adresă, Sector 3 fix) → preț manoperă, buget (doar Cumpărături), summary „manoperă + 8% comision (+ buget blocat)” using `feeFor`/`holdAmount` → if no saved card, PaymentSheet setup mode (card, Apple Pay, Google Pay; PayPal if Stripe shows it) → insert task with `fee_bani = feeFor(labor)`.
- Client-side `validateTask` runs before insert; server trigger is the real guard.

- [ ] **Step 1:** Tests: setup-card creates customer once; `setup_intent.succeeded` stores pm.
- [ ] **Step 2–4:** FAIL → implement → PASS; post a task on simulator with card `4242 4242 4242 4242`.
- [ ] **Step 5:** Commit `feat: card setup and task posting`

### Task 7: Acceptarea și blocarea banilor

**Files:**
- Create: `supabase/functions/accept-task/index.ts` (+ handler, test), `supabase/functions/confirm-hold/index.ts`; Modify: `app/app/task/[id].tsx` (create)

**Interfaces:**
- Produces: `POST /accept-task {taskId}` → `{ status: 'accepted' | 'needs_client_auth' }` or 409 „Task-ul a fost luat”.
  1. Provider must have `id_verified && payouts_enabled`, else 403.
  2. Claim atomically: `update tasks set provider_id=$me, status='accepted', accepted_at=now() where id=$id and status='open' returning *`; 0 rows → 409.
  3. `paymentIntents.create({ amount: holdAmount(t), currency:'ron', customer, payment_method: default_payment_method, off_session:true, confirm:true, capture_method:'manual', metadata:{task_id} }, { idempotencyKey: 'hold-' + taskId + '-' + acceptedAt })`.
  4. Success → save `payment_intent_id`, ledger `hold`. `authentication_required` → status `needs_client_auth` (client opens task, app calls `confirm-hold` which returns PI client secret for `handleNextAction`). Any other card error → reset `provider_id=null, status='open'`, return 402 „Plata clientului a eșuat”.
- Task screen shows per role/status the one action: Accept / Confirmă plata / Gata / Am primit / Reclamație.

- [ ] **Step 1:** Tests (fake Stripe): two concurrent accepts → one 200, one 409, Stripe called once; `authentication_required` → `needs_client_auth`; card declined → task back to `open`, provider cleared; unverified provider → 403.
- [ ] **Step 2–4:** FAIL → implement → PASS; on simulator accept with `4242…` (accepted) and `4000 0025 0000 3155` (needs_client_auth, then confirm).
- [ ] **Step 5:** Commit `feat: accept task with card hold`

### Task 8: „Gata”, bonul și încasarea

**Files:**
- Create: `supabase/functions/mark-done/index.ts` (+ handler, test); Modify: `app/app/task/[id].tsx`

**Interfaces:**
- Produces: `POST /mark-done {taskId, receiptBani?, receiptPath?}` (assigned provider only, status `accepted`).
  - Category `requires_receipt` → both receipt fields required, `validateReceipt` must pass; else they must be absent.
  - `paymentIntents.capture(pi, { amount_to_capture: captureAmount(...) }, { idempotencyKey: 'capture-' + taskId })`; store `charge_id = latest_charge`, `receipt_bani`, `done_at`, status `done`; ledger `capture` + `fee`.
- App: provider takes photo (`expo-image-picker`), uploads to `receipts/<taskId>/<uuid>.jpg`, enters amount in lei (converted to bani with `Math.round(lei*100)`).

- [ ] **Step 1:** Tests: receipt 20001 with budget 20000 → 400 „Suma de pe bon depășește bugetul”, no capture; shopping without photo → 400; non-shopping with receipt → 400; correct shopping capture amount = labor + fee + receipt; called twice → one capture (idempotency).
- [ ] **Step 2–4:** FAIL → implement → PASS; simulator: shopping task 30 lei + bon 187,50 lei → Stripe dashboard shows 219,90 lei captured, rest released.
- [ ] **Step 5:** Commit `feat: mark done with receipt and capture`

### Task 9: Confirmare, reclamație, transferuri și cron

**Files:**
- Create: `supabase/functions/_shared/payouts.ts` (+ `payouts_test.ts`), `supabase/functions/confirm-delivery/index.ts`, `supabase/functions/open-dispute/index.ts`, `supabase/functions/release-due/index.ts`; Modify: `supabase/migrations/…_cron.sql` (pg_cron every 5 min → `release-due`)

**Interfaces:**
- Produces:
  - `releaseReceipt(task, stripe, db)`: if `receipt_bani > 0` and `receipt_released_at is null` → `transfers.create({ amount: receipt_bani, currency:'ron', destination, source_transaction: charge_id }, { idempotencyKey: 'receipt-' + id })`, set `receipt_released_at`, ledger `receipt_transfer`.
  - `releaseLabor(task, stripe, db)`: same with `labor_bani`, key `'labor-' + id`, set `labor_released_at`, status `paid_out`, ledger `labor_transfer`.
  - `POST /confirm-delivery {taskId}` (client, status `done`) → `releaseReceipt` then `releaseLabor`.
  - `POST /open-dispute {taskId, text}` (client, status `done`, within 48h of `done_at`) → status `disputed` (resolution in Plan 3).
  - `release-due`: for `done` tasks: receipt if `done_at + 30 min < now`; labor if `done_at + 48 h < now`. For `needs_client_auth` older than 2h: cancel PI, back to `open`. For `accepted` tasks whose `accepted_at + 6.5 days < now`: cancel PI, status `expired`. Skips `disputed`. A failed transfer leaves the `*_released_at` null so the next run retries; error logged.
- Payouts from the Connect account to the provider's IBAN use Stripe's automatic payout schedule (daily).

- [ ] **Step 1:** Tests (fake Stripe + fake clock): confirm releases both once; running `release-due` twice after 48h → exactly one labor transfer; disputed task → no transfers; transfer throws → `labor_released_at` stays null and next run retries; receipt released at 31 min but labor not; `needs_client_auth` at 2h01 → `open`.
- [ ] **Step 2–4:** FAIL → implement → PASS; simulator end-to-end with test card; Stripe dashboard shows two transfers to the provider account.
- [ ] **Step 5:** Commit `feat: delivery confirmation, disputes hold, scheduled releases`

### Task 10: Verificare cap-coadă și predare

- [ ] **Step 1:** Run all tests: `deno test supabase/functions`, `supabase test db`, `cd app && npx jest` → all PASS.
- [ ] **Step 2:** Manual run in Test mode, recorded in `docs/beta-checklist.md`: client posts shopping task → provider accepts → marks done with receipt → client confirms → ledger sums: `capture = fee + receipt_transfer + labor_transfer` for that task (SQL query in the checklist).
- [ ] **Step 3:** `README.md`: how to run locally, env vars (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `BETA_MANUAL_ID`), how to deploy functions, how to mark a provider verified in beta.
- [ ] **Step 4:** Push to the founder's private GitHub repo; commit `docs: readme and beta checklist`.

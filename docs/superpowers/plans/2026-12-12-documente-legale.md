# Documente legale în aplicație – plan de implementare

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cele 5 documente legale, aliniate la aplicație, se citesc în app; acceptarea Termenilor, bifa de retragere și ștergerea contului sunt salvate în baza de date.

**Architecture:** Textele stau ca markdown simplu în `app/lib/legal/*.ts` (un string per document) și se afișează cu un renderer mic (`#`, `##`, `-`, `>`, paragraf). Acordurile se țin în Postgres: tabel `consents` (înscriere) și coloane pe `tasks` (retragere). Ștergerea = RPC care dezactivează contul + funcție de curățare rulată zilnic de pg_cron.

**Tech Stack:** Expo Router, Supabase (Postgres, RLS, pg_cron), jest-expo, pgTAP.

**Spec:** `docs/superpowers/specs/2026-12-12-documente-legale-design.md`

## Global Constraints
- Versiuni: `TERMS_VERSION = '1.0'`, `WITHDRAWAL_VERSION = 'B2-1.0'`.
- Bifele nu sunt niciodată pre-bifate; cele două acorduri de la înscriere sunt bife separate.
- Fără dependențe noi.
- Textele: 8% plătit de client doar pe manoperă; fără Oferte; anulare gratuită până la 12h, apoi 30% din manoperă la prestator; buget cumpărături max. 300 lei, bonul fără comision; programare max. 5 zile; login cu telefon + SMS.
- Datele DAC7 (`provider_tax_info`) și tranzacțiile nu se șterg.

## Review Focus
- Utilizator vechi (are cont, n-a acceptat v1.0): după update vede ecranul de acord, nu tab-urile.
- Cont cu cerere de ștergere care se loghează din nou: e scos afară cu mesaj, nu intră în app.
- Cerere de ștergere cu task activ (accepted/done/disputed/needs_client_auth): contul se dezactivează, curățarea așteaptă.
- Task inserat direct prin API fără versiunea bifei de retragere: refuzat de baza de date.
- Documentele se deschid fără cont (din login).

---

### Task 1: Baza de date – acorduri și ștergere cont
**Files:** Create `supabase/migrations/20261212000001_legal.sql`, `supabase/migrations/20261212000002_purge_cron.sql` (platform-only), `supabase/tests/legal_test.sql`; Modify `supabase/tests/rls_test.sql` (inserturile de task primesc `withdrawal_consent_version`).

**Produces:** tabel `public.consents(user_id uuid, kind text in ('terms','unusual_clauses'), version text, accepted_at timestamptz)`, PK `(user_id, kind, version)`; coloane `tasks.withdrawal_consent_version text`, `tasks.withdrawal_consent_at timestamptz` (setată de trigger); `profiles.deletion_requested_at timestamptz`; RPC `public.request_account_deletion() returns void`; `public.purge_deleted_accounts() returns int` (doar service_role).

- [ ] Teste pgTAP: user inserează propriul consent, nu pe al altuia; task fără `withdrawal_consent_version` → eroare P0001; task cu versiune → `withdrawal_consent_at` nenul; `request_account_deletion()` setează `deletion_requested_at` și anulează task-urile proprii `open`; purge: user fără task-uri după 15 zile → șters din `auth.users`; user cu task `paid_out` → profil anonimizat (`phone`, `full_name` null), rândul rămâne; user cu task `accepted` → neatins; `authenticated` nu poate apela purge.
- [ ] Rulează `./scripts/test-db.sh` → FAIL. Scrie migrația. Rulează → PASS. Commit.

### Task 2: Textele documentelor
**Files:** Create `app/lib/legal/termeni.ts`, `confidentialitate.ts`, `cookies.ts`, `moderare.ts`, `stergere.ts`, `app/lib/legal/index.ts` (`LEGAL_DOCS: {slug,title,body}[]`, `TERMS_VERSION`, `WITHDRAWAL_VERSION`, `WITHDRAWAL_TEXT`, `UNUSUAL_CLAUSES_TEXT`).
- [ ] Test jest `legal.test.ts`: niciun document nu conține „4%”, „Ofert”, „parol”; Termenii conțin „8%” și „12 ore”. → FAIL, scrie textele, → PASS. Commit.

### Task 3: Ecrane – documente, acord, ștergere, bifa de retragere
**Files:** Create `app/app/legal/index.tsx`, `app/app/legal/[doc].tsx`, `app/app/consent.tsx`, `app/app/delete-account.tsx`, `app/lib/account.ts` (`useAccountGate(session) → {consented?: boolean, deleting?: boolean}` + `refreshAccountGate()`); Modify `app/components/ui.tsx` (`Check`), `app/app/_layout.tsx`, `app/app/(auth)/login.tsx`, `app/app/(tabs)/profile.tsx`, `app/app/task/new.tsx`.
- [ ] Teste jest: consent – butonul e inactiv până la ambele bife, apoi inserează 2 rânduri cu versiunea `1.0`; task nou – „Postează” inactiv fără bifa de retragere, insert conține `withdrawal_consent_version: 'B2-1.0'`; delete-account – apelează `rpc('request_account_deletion')` și `signOut`.
- [ ] → FAIL, implementează, → PASS; `npx tsc --noEmit` curat. Commit.

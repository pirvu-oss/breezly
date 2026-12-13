# Beezly beta: UI, plimbare live, portofel — plan de implementare

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Logare și parolă nouă mai clare, poză de profil verificată, plimbare live pe hartă cu albina, chat cu acțiuni rapide, portofel cu retragere, plus lista de lansare.

**Architecture:** Expo Router + Supabase (RLS, RPC-uri `security definer`, Realtime pe tabele) + Edge Functions Deno pentru Stripe. Fiecare task = un PR separat din `main`.

**Tech Stack:** Expo SDK 58, React Native 0.88, react-native-svg, expo-location, react-native-maps + expo-task-manager (noi, instalate de fondator), Supabase, Stripe Connect Express.

**Spec:** `docs/superpowers/specs/2026-12-13-beta-ui-plimbare-portofel-design.md`

## Global Constraints
- Toate textele în română, tonul „roiul de vecini”; culori doar din `lib/theme.ts` (+ `#E89B00` pentru miere pe crem).
- Sumele în bani (integer). Beezly nu ține bani: soldul și retragerile sunt în contul Stripe Connect al prestatorului.
- Orice tabel nou: `revoke all` de la anon/authenticated, grant-uri pe coloane, RLS.
- Punctele GPS: cel mult unul la 10 s sau 15 m; maxim 2000 de puncte pe task.
- Pachete noi doar prin `npx expo install` (de fondator). Testele: `npx tsc --noEmit && npm test` (app), `deno task test` (funcții), `scripts/test-db.sh` (SQL).

## Review Focus
1. Parola nouă: codul greșit trebuie să te întoarcă la pasul cu codul, nu să te logheze fără parolă nouă — `verifyOtp` rulează abia la pasul 3 (test în Task 1).
2. Un străin nu poate scrie puncte GPS pe task-ul altcuiva și nici citi traseul (test SQL în Task 3).
3. Puncte după „Am terminat plimbarea” sau după „Gata” sunt refuzate (test SQL în Task 3).
4. Retragerea cu sold 0 nu cheamă Stripe și dă mesaj clar; dublu-tap nu face două retrageri (idempotency key) (test Deno în Task 5).
5. Poza de profil a altcuiva nu poate fi suprascrisă (path-ul trebuie să înceapă cu id-ul tău) (test SQL în Task 2).

---

### Task 1: Logare mai aerisită + parola nouă în 3 pași
**Files:** Modify `app/app/(auth)/login.tsx`, `app/__tests__/login.test.tsx`
- [ ] Test: „resets a forgotten password in three steps”: email → `Trimite codul` → ecranul „Scrie codul” → `Continuă` cu cod de 5 cifre dă „Scrie cele 6 cifre din email” → cu `123456` ajunge la „Alege parola nouă” fără să cheme `verifyOtp` → `Schimbă parola` cheamă `verifyOtp({email, token:'123456', type:'recovery'})` apoi `updateUser({password})`. Cod respins → înapoi la pasul cu codul cu „Cod greșit sau expirat”.
- [ ] Modes: `'forgot' | 'code' | 'newpass'` în loc de `'reset'`; fiecare are „‹ Înapoi”.
- [ ] Antet: `BeeMark` + „beezly” în Pacifico (`Pacifico_400Regular`), tagline „Need Help? Bee Happy”.
- [ ] Commit, PR.

### Task 2: Poză de profil + verificare
**Files:** Create `supabase/migrations/20261213000001_avatars.sql`, `supabase/tests/avatars_test.sql`; Modify `app/components/ui.tsx` (`Avatar` primește `path?: string | null`), `app/app/(tabs)/profile.tsx`, `app/app/user/[id].tsx`, `app/app/admin/index.tsx`, `app/components/Badges.tsx`, `app/lib/avatar.ts` (nou)
**Interfaces:** Produces `profiles.avatar_path text`, `profiles.avatar_status text ('pending'|'approved'|'rejected')`, RPC `set_avatar(p_path text) returns void`, RPC `review_avatar(p_user uuid, p_ok boolean) returns void` (doar admin), `public_profile(...)->>'avatar_path'` (doar dacă aprobată) + insigna `poza`; `avatarUrl(path: string): string` și `pickAndUploadAvatar(uid: string): Promise<string | null>` în `lib/avatar.ts`.
- [ ] SQL test: path care nu începe cu `<uid>/` → eroare; după `set_avatar` status `pending`; non-admin `review_avatar` → eroare; după aprobare `public_profile` are `avatar_path` și insigna `poza`; după respingere nu.
- [ ] Bucket public `avatars`, scriere doar în folderul propriu.
- [ ] Notificare „Poza ta de profil a fost aprobată / respinsă”.
- [ ] UI: profil → atingi avatarul → alegi poza (decupaj pătrat) → „În verificare”; admin → tab „Poze” cu Aprobă/Respinge; prestator fără poză aprobată vede „Adaugă o poză de profil ca să poți accepta task-uri” în loc de Accept.

### Task 3: Plimbare live + chat cu acțiuni rapide
**Files:** Create `supabase/migrations/20261213000002_walks.sql`, `supabase/tests/walks_test.sql`, `app/lib/walk.ts`, `app/components/WalkMap.tsx`, `app/components/BeeMarker.tsx`; Modify `app/app/task/[id].tsx`, `app/app/chat/[taskId].tsx`, `app/lib/chat.ts`, `app/app/_layout.tsx`, `app/app.json`, `app/__tests__/chat.test.tsx`
**Interfaces:** Produces `tasks.walk_started_at`, `tasks.walk_ended_at`, `tasks.walk_distance_m int`; table `task_track(id bigserial, task_id uuid, lat double precision, lng double precision, at timestamptz)`; RPC `start_walk(p_task uuid) returns timestamptz`, `end_walk(p_task uuid) returns integer` (metri, haversine pe puncte); `messages.kind text default 'text'` ∈ `text, photo, photo_request, ok_check, ok, issue`; în app: `startWalk(taskId)`, `endWalk(taskId)`, `WALK_TASK`, `<WalkMap taskId live />`.
- [ ] SQL test: doar prestatorul pornește/oprește; puncte acceptate doar între start și stop și cât task-ul e `accepted`; străinul nu citește traseul; `end_walk` pe 3 puncte cunoscute dă distanța corectă ±1 m; clientul primește notificarea „Plimbarea a început”.
- [ ] App: buton „🐾 Începe plimbarea” (prestator, task acceptat), harta cu albina pentru client, „Am terminat plimbarea”, raport (durată, distanță, traseu). La Pet care, „Gata” cere plimbarea încheiată.
- [ ] Chat: clientul „📸 Cere o poză”, „Totul ok?”; prestatorul vede butoane mari de răspuns + „⚠️ Problemă” cu motive.
- [ ] `app.json`: permisiuni locație în fundal (iOS + Android).

### Task 4: Restul ecranelor în aceeași tentă
**Files:** Modify `app/app/task/[id].tsx` (cronologie de status sus, carduri curate), `app/components/TaskCard.tsx` (pastilă de status colorată).
- [ ] Inclus în PR-ul din Task 3 (aceleași fișiere).

### Task 5: Portofel
**Files:** Create `supabase/functions/wallet/{handler.ts,handler_test.ts,index.ts}`, `app/app/wallet.tsx`; Modify `supabase/functions/_shared/fake_stripe.ts`, `supabase/functions/stripe-onboard/handler.ts` (+test), `app/app/_layout.tsx`, `app/app/(tabs)/profile.tsx`
**Interfaces:** `wallet(userId, body: { action?: 'get' | 'payout' }, deps: { db: Repo; stripe: Stripe }) => Promise<Wallet | { payoutId: string; amount: number }>`; `Wallet = { available: number; pending: number; payouts: {id, amount, status, arrival_date}[]; earnings: {id, amount, created}[] }` (bani).
- [ ] Deno tests: fără cont Connect → 400 „Devino întâi prestator”; `get` setează programul de retragere pe manual dacă nu e; `payout` cu disponibil 0 → 400 „Nu ai bani disponibili de retras” fără `payouts.create`; `payout` cu 12345 → `payouts.create({amount:12345,currency:'ron'},{stripeAccount, idempotencyKey})`.
- [ ] Onboard nou: `settings.payouts.schedule.interval = 'manual'`.
- [ ] Ecran: card mare negru cu „Disponibil”, „În așteptare”, buton „Retrage pe IBAN”, istoric.

### Task 6: Documente
**Files:** Create `docs/lansare-checklist.md`, `docs/idei-categorii.md`.

### Task 7: Verificare finală
- [ ] `scripts/test-db.sh` (fără pgTAP local: migrațiile rulează curat pe Postgres 16), sintaxa TSX verificată cu `tsc --noResolve`; fondatorul rulează `npx tsc --noEmit && npm test` și `deno task test`.

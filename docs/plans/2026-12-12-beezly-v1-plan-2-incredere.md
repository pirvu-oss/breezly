# Beezly v1 — Plan 2: încredere (recenzii, insigne, chat, notificări)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** După un task, clientul și prestatorul se notează reciproc; oricine vede profilul public al celuilalt (notă, task-uri, insigne, recenzii „Ce spun vecinii”); cele două părți vorbesc într-un chat pe task (text + poze) fără să-și dea numerele; fiecare pas important ajunge ca notificare push; în timpul task-ului există SOS (112) și „Distribuie task-ul”.

**Architecture:** Totul nou stă în Postgres, cu RLS: tabele `reviews`, `messages`, `push_tokens`, `notifications` (coadă de trimis) și o funcție `public_profile(uuid)` care întoarce doar câmpurile publice. Notificările se scriu în coadă de triggere SQL (status task, mesaj nou, task nou) și le trimite Edge Function-ul `send-push` către Expo Push API. Pe Supabase, un trigger `pg_net` cheamă `send-push` imediat după fiecare rând nou, iar un cron la 1 minut reîncearcă ce a rămas. Chatul folosește Supabase Realtime pe `messages`.

**Tech Stack:** Expo Router, expo-notifications, Supabase (Postgres, RLS, Realtime, Storage, pg_net, pg_cron), Deno, jest-expo, pgTAP.

**Spec:** `docs/2026-12-11-beezly-v1-design.md`, secțiunea „Încredere” și „Siguranță”.

## Global Constraints
- Recenzie: 1–5 stele întregi, text opțional ≤ 500 caractere, **una per autor per task**, doar de la client sau prestatorul task-ului, doar când task-ul e `done` sau `paid_out`, cel mult **14 zile** după `done_at`. Nu se editează și nu se șterg de utilizator.
- Profil public: prenume + inițiala numelui (niciodată telefon, adresă, CNP), membru din, notă medie, număr de recenzii, task-uri finalizate ca prestator, insigne, ultimele 20 de recenzii.
- Insigne: **Telefon confirmat** (are telefon), **Identitate verificată** (`id_verified`), **Albină harnică** (≥ 10 task-uri `paid_out` ca prestator și notă medie ≥ 4,5), **Cazier curat** (`record_checked_at` nenul, bifat de admin; opțional, nu se cere nimănui).
- Chat: doar clientul și prestatorul task-ului; apare după acceptare (`needs_client_auth`, `accepted`, `done`, `disputed`, `paid_out`); se scrie doar cât task-ul e activ (`needs_client_auth`, `accepted`, `done`, `disputed`), după aceea e doar de citit. Text ≤ 2000 caractere sau o poză în bucket privat `chat`, cale `<task_id>/<fișier>`.
- Notificări (texte în română): task nou în Sector 3 → toți prestatorii verificați; acceptat / confirmă plata / gata → client; reclamație → prestator; bani primiți (`paid_out`) → prestator; mesaj nou → cealaltă parte. Conținutul unui mesaj de chat nu intră în notificare (doar „Mesaj nou de la X”).
- Utilizatorii cu `deletion_requested_at` nu primesc notificări și nu pot scrie recenzii sau mesaje.
- O singură dependență nouă: `expo-notifications`.

## Review Focus
1. Un străin (nici client, nici prestator pe task) nu poate citi sau scrie mesaje, nici vedea pozele din chat.
2. Un client nu-și poate nota singur prestatorul de două ori, nici înainte de „gata”, nici pe task-ul altcuiva.
3. Profilul public nu scapă telefonul sau numele complet.
4. `send-push` rulat de două ori pe aceeași coadă nu trimite dublu; token-urile moarte (`DeviceNotRegistered`) se șterg.
5. Un prestator deja verificat care a cerut ștergerea contului nu mai primește „task nou”.

## Amânat (nu în planul ăsta)
- „% la timp” pe profil: are nevoie de check-in cu poză la sosire (Plan 3).
- Check-in / check-out cu poză, locația în SOS, „Cere ajutor” direct din profil (Plan 3).
- Recenzii „oarbe” (ascunse până notează amândoi), raportarea unei recenzii (vine cu „Raportează”, Plan 3).
- Ecran admin pentru bifa de cazier (Plan 3, panoul admin). Până atunci: `update profiles set record_checked_at = now() where id = ...`.

---

### Task 1: Baza de date — recenzii, profil public, insigne
**Files:** Create `supabase/migrations/20261212000003_trust.sql`, `supabase/tests/trust_test.sql`.

**Produces:**
- `profiles.record_checked_at timestamptz` (doar admin/service_role).
- `public.reviews(task_id uuid, author_id uuid, subject_id uuid, stars smallint 1..5, body text ≤500, created_at)`, PK `(task_id, author_id)`. Trigger `before insert` setează `subject_id` = cealaltă parte și verifică regulile; RLS: select pentru oricine autentificat, insert doar `author_id = auth.uid()`.
- `public.public_profile(p_id uuid) returns jsonb` (security definer): `{id, name, member_since, is_provider, rating, reviews_count, tasks_done, badges: text[], reviews: [{stars, body, created_at, author_name}]}`.
- [ ] pgTAP: clientul notează prestatorul pe task `paid_out` → `subject_id` = prestator; a doua recenzie → eroare; recenzie pe task `accepted` → eroare; străin → eroare; după 15 zile → eroare; 6 stele → eroare; `public_profile` nu conține telefonul; insigna Albină harnică apare la 10 task-uri cu medie 5 și lipsește la 9; utilizatorul nu-și poate seta `record_checked_at`.
- [ ] `./scripts/test-db.sh` → FAIL, scrie migrația → PASS. Commit.

### Task 2: Baza de date — chat
**Files:** Create `supabase/migrations/20261212000004_chat.sql`, `supabase/tests/chat_test.sql`.

**Produces:** `public.messages(id bigserial, task_id, sender_id, body text, image_path text, created_at)`, check: exact unul dintre `body`/`image_path`; RLS select/insert după regulile de chat; bucket privat `chat` cu politici pe `storage.objects`; tabela adăugată în publicația `supabase_realtime` dacă există.
- [ ] pgTAP: clientul și prestatorul scriu pe task `accepted`; străinul nu citește și nu scrie; nimeni nu scrie pe task `open` sau `paid_out`; pe `paid_out` se citește; nu poți scrie în numele altuia; poza din `chat/<task>/x.jpg` o pot insera părțile, nu străinul.
- [ ] FAIL → migrație → PASS. Commit.

### Task 3: Baza de date — coada de notificări
**Files:** Create `supabase/migrations/20261212000005_notifications.sql`, `supabase/migrations/20261212000006_push_cron.sql` (doar platformă), `supabase/tests/notifications_test.sql`.

**Produces:** `public.push_tokens(token text pk, user_id, created_at)` (utilizatorul își gestionează doar token-urile lui); `public.notifications(id bigserial, user_id, title, body, data jsonb, created_at, sent_at)` (utilizatorul își citește doar ale lui, scrie doar service_role); triggere `after insert on tasks`, `after update of status on tasks`, `after insert on messages` care pun rânduri în coadă. Migrația de platformă: trigger `pg_net` pe `notifications` → `/functions/v1/send-push` și cron `send-push` la fiecare minut.
- [ ] pgTAP: task nou → un rând pentru fiecare prestator verificat, niciunul pentru client, niciunul pentru prestatorul care și-a cerut ștergerea; `accepted` → rând pentru client; `paid_out` → rând pentru prestator; mesaj → rând pentru cealaltă parte, fără textul mesajului; utilizatorul nu vede notificările altuia și nu-și poate insera notificări.
- [ ] FAIL → migrație → PASS. Commit.

### Task 4: Edge Function `send-push`
**Files:** Create `supabase/functions/send-push/handler.ts`, `handler_test.ts`, `index.ts`.

**Interfaces:** `sendPush(deps: { db: PushRepo; send: (msgs: ExpoMessage[]) => Promise<ExpoTicket[]> }): Promise<{ sent: number }>`; `PushRepo` = `claimUnsent(limit)`, `tokensFor(userIds)`, `deleteTokens(tokens)`. `claimUnsent` marchează `sent_at` în același UPDATE care le citește (`update … where sent_at is null … returning`), deci două rulări nu iau aceleași rânduri.
- [ ] Teste Deno: un rând + două token-uri → două mesaje Expo cu titlul și `data`; a doua rulare nu mai trimite nimic; ticket `DeviceNotRegistered` → token șters; utilizator fără token → rândul se consumă fără trimitere; loturi de max. 100 mesaje.
- [ ] FAIL → implementare → PASS. `index.ts` cere `x-cron-secret` ca `release-due`. Commit.

### Task 5: Aplicația — notificări push
**Files:** Create `app/lib/push.ts` (`registerForPush(): Promise<void>`); Modify `app/app/_layout.tsx` (înregistrare după intrare, tap pe notificare → `router.push(data.url)`), `app/app.json` (plugin `expo-notifications`), `app/package.json`.
- [ ] `EXPO_OFFLINE=1 npx expo install expo-notifications`. Test jest: cu permisiune → upsert în `push_tokens`; fără permisiune → nimic. → FAIL, implementare → PASS. Commit.

### Task 6: Aplicația — chat
**Files:** Create `app/app/chat/[taskId].tsx`, `app/lib/chat.ts`; Modify `app/app/(tabs)/messages.tsx` (lista conversațiilor: task-urile mele cu prestator, ultimul mesaj), `app/app/task/[id].tsx` (buton „Mesaje”), `app/app/_layout.tsx`.
- [ ] Teste jest: trimite text → insert cu `task_id`, `sender_id`, `body`; câmp gol → nimic; pe task `paid_out` câmpul lipsește și apare „Conversația s-a încheiat”. → FAIL, implementare → PASS. Commit.

### Task 7: Aplicația — recenzii, profil public, insigne, SOS, distribuie
**Files:** Create `app/app/user/[id].tsx` (profil public), `app/components/ReviewForm.tsx`, `app/components/Badges.tsx`; Modify `app/app/task/[id].tsx` (formular de notă după `done`/`paid_out` dacă n-am notat, link la profilul celeilalte părți, SOS + Distribuie cât e `accepted`), `app/app/(tabs)/profile.tsx` (nota și insignele mele, link „Profilul meu public”).
- [ ] Teste jest: formularul nu trimite fără stele, trimite `{task_id, author_id, stars, body}`; profilul public afișează nota, insignele și recenziile primite de la `rpc('public_profile')`. → FAIL, implementare → PASS; `npx tsc --noEmit` curat. Commit.

### Task 8: Verificare și predare
- [ ] `./scripts/test-db.sh`, `cd supabase/functions && deno task test`, `cd app && npx jest && npx tsc --noEmit` → toate PASS.
- [ ] README + `docs/beta-checklist.md`: secretul pentru `send-push`, cum se testează notificările pe telefon (Expo Go nu mai primește push pe Android: build de dezvoltare), cum se bifează cazierul.
- [ ] PR către `main`.

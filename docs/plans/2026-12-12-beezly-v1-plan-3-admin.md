# Beezly v1 — Plan 3: admin, reclamații, raportări, DAC7

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fondatorul (rol admin) rezolvă din aplicație reclamațiile cu bani (plată integrală, rambursare parțială, rambursare totală), raportările DSA (respinge, ascunde o recenzie, suspendă un cont), verifică prestatorii (identitate, cazier) și exportă CSV-ul DAC7 pe trimestru. Utilizatorii primesc ce a rămas amânat din Plan 2: „Raportează” pe task, profil, recenzie și mesaj; check-in cu poză la sosire și „% la timp” pe profil; „Cere ajutor” direct din profilul unui prestator; locația la SOS; poze la reclamație; export „Datele mele” (GDPR).

**Architecture:** Mișcările de bani stau într-un singur Edge Function nou, `resolve-dispute`, construit pe `release()` din `_shared/payouts.ts` (deja idempotent) plus un refund Stripe cu cheie de idempotență. Tot restul e SQL: tabele noi (`reports`), coloane noi pe `tasks` / `profiles` / `reviews`, funcții `security definer` care verifică `is_admin()` (`resolve_report`, `admin_set_provider`, `dac7_report`), `check_in` și `my_data`. Panoul admin e o secțiune `/admin` în aceeași aplicație, vizibilă doar pentru `is_admin`.

**Tech Stack:** Expo Router, expo-location (singura dependență nouă), Supabase (Postgres, RLS, Storage), Deno, Stripe Refunds, jest-expo, pgTAP.

**Spec:** `docs/2026-12-11-beezly-v1-design.md` (Reclamații, Siguranță, Evidența banilor, GDPR, Potrivirea) și `app/lib/legal/moderare.ts` (cap. 4, 5, 7, 11).

## Global Constraints
- **Reclamație → decizie admin.** Doar pe task `disputed`. Trei rezultate:
  - `pay`: bonul (dacă n-a plecat) + toată manopera la prestator → `paid_out`.
  - `partial` cu `refundBani` între 1 și manopera − 1: clientul primește înapoi `refundBani` + partea de comision `round(refundBani × 8%)`; prestatorul primește bonul (dacă n-a plecat) + `manopera − refundBani` → `paid_out`.
  - `refund`: clientul primește manopera + comisionul + bonul dacă n-a fost deja rambursat prestatorului; prestatorul nu primește manoperă → status nou `refunded`.
  - Decizia are o motivare scrisă (≥ 10 caractere), salvată pe task și trimisă amândurora ca notificare.
  - Rulat de două ori (sau reluat după o eroare la jumătate) nu plătește și nu rambursează dublu: decizia se scrie prima, refundul are cheie de idempotență și e căutat în Stripe înainte de a fi creat, transferul trece prin `release()`.
- **Poze la reclamație:** max. 3, bucket privat `disputes`, cale `<task_id>/<fișier>`; le încarcă doar clientul cât task-ul e `done`; le văd părțile și adminul.
- **Raportări (DSA art. 16):** oricine autentificat raportează un `task`, `user`, `review` sau `message`, cu un motiv din listă și detalii opționale ≤ 1000 caractere. Raportorul își vede doar raportările lui; celălalt nu află cine l-a raportat. Adminul decide: `dismiss` (respinge), `resolve` (rezolvat fără măsură), `hide_review` (doar pentru recenzii), `ban_user` (suspendă autorul conținutului). Motivarea e obligatorie (≥ 10 caractere). Raportorul primește notificare cu decizia; cel afectat de o măsură primește motivarea (art. 17).
- **Cont suspendat** (`profiles.banned_at`): nu postează, nu acceptă (nici nu vede task-uri deschise), nu scrie în chat, nu notează; task-urile lui deschise se anulează; aplicația îi arată „Cont suspendat” cu motivul și adresa de contestație. Ridicarea suspendării: SQL (contestație pe e-mail, beta).
- **Recenzie ascunsă** (`reviews.hidden_at`): nu mai apare în profilul public și nu intră în notă.
- **Check-in:** doar prestatorul task-ului, doar cât e `accepted`, cel mai devreme cu 2h înainte de ora task-ului, o singură dată, cu o poză în bucket privat `checkins`. La timp = check-in ≤ ora task-ului + 15 minute. Clientul primește „Prestatorul a ajuns”.
- **„% la timp”** pe profil: procentul de task-uri cu check-in la timp din task-urile cu check-in; lipsește până la primul check-in.
- **„Cere ajutor”:** din profilul public al unui prestator verificat; task-ul nou are `requested_provider_id`; 2 ore doar acel prestator îl vede și îl poate accepta și doar el primește notificarea; apoi devine public. Nu poți cere ajutor de la tine.
- **SOS:** apasă → se deschide apelul 112 și pe ecran apar coordonatele GPS (dacă ai dat voie) și adresa task-ului, plus „Trimite locația unui apropiat” (link Google Maps). Telefoanele trimit oricum locația automat la 112 (AML); coordonatele sunt o rezervă.
- **DAC7:** `dac7_report(an, trimestru)` doar pentru admin, câte un rând per prestator cu date fiscale: nume legal, CNP, adresă, data nașterii, număr de task-uri plătite, venit (suma transferurilor de manoperă din trimestru, fără bon), comision Beezly pe acele task-uri, rambursări parțiale. Granițele trimestrului în ora României. IBAN-ul nu e la noi (e la Stripe); se ia din Stripe Dashboard.
- **Datele mele:** `my_data()` întoarce JSON cu profilul, consimțămintele, datele fiscale, task-urile, recenziile scrise și primite, mesajele trimise și raportările făcute de utilizator.
- O singură dependență nouă: `expo-location`.

## Review Focus
1. Un utilizator obișnuit nu poate apela `resolve-dispute`, `resolve_report`, `admin_set_provider` sau `dac7_report`, nici citi raportările altora.
2. `resolve-dispute` rulat de două ori, sau după o eroare între refund și transfer, mută banii o singură dată; suma refund + transferuri ≤ încasarea.
3. Un cont suspendat nu poate posta, accepta, scrie sau nota.
4. Un task „Cere ajutor” nu e vizibil și nu poate fi acceptat de alt prestator în primele 2h.
5. Profilul public nu arată recenziile ascunse și nu scapă cine a raportat.

## Amânat (nu în planul ăsta)
- Check-out cu poză (azi „Gata” + bonul țin loc de check-out), verificarea GPS a check-in-ului.
- Secțiunea „Decizii și contestații” în aplicație: contestațiile vin pe e-mail în beta; ridicarea suspendării se face din SQL.
- Notificare către ceilalți prestatori când un task „Cere ajutor” devine public după 2h (apare oricum în listă).
- Pagina web publică de ștergere a contului, raportul de transparență DSA.
- IBAN-ul în exportul DAC7 (se poate lua din Stripe API la lansare).

---

### Task 1: Baza de date — reclamații rezolvate, suspendare, check-in, „Cere ajutor”
**Files:** Create `supabase/migrations/20261212000007_refunded_status.sql` (doar `alter type … add value 'refunded'`, separat ca să poată fi folosit în migrația următoare), `supabase/migrations/20261212000008_admin.sql`, `supabase/tests/admin_test.sql`.

**Produces:**
- `tasks`: `dispute_photos text[]`, `dispute_resolution text check in ('pay','partial','refund')`, `dispute_refund_bani int`, `dispute_note text`, `dispute_resolved_at`, `checked_in_at`, `checkin_path`, `requested_provider_id uuid` (insert de client).
- `profiles.banned_at`, `profiles.banned_reason`; `reviews.hidden_at`.
- `check_new_task`: refuză clientul suspendat; `requested_provider_id` trebuie să fie prestator verificat, nesuspendat, altul decât clientul.
- `is_verified_provider()` și `chat_party()` și `check_new_review()` refuză contul suspendat.
- `tasks_select`: task-ul cerut direct e vizibil altor prestatori doar după 2h.
- `check_in(p_task uuid, p_path text)`; bucket-uri private `checkins`, `disputes` cu politici.
- `admin_set_provider(p_user uuid, p_id_verified boolean, p_record_checked boolean)`.
- `public_profile`: `on_time_pct`, fără recenziile ascunse, recenziile au `task_id` și `author_id` (pentru Raportează).
- Notificări: check-in → client; task cerut direct → doar prestatorul cerut; `refunded` și `paid_out` după reclamație → amândoi, cu motivarea.
- [ ] pgTAP: clientul suspendat nu postează; prestatorul suspendat nu vede task-uri deschise și nu scrie în chat; task cerut direct: invizibil altui prestator, vizibil celui cerut, vizibil tuturor după 2h; nu-ți poți cere ție; check-in: doar prestatorul, doar `accepted`, nu de 2 ori, nu cu 3h înainte; `on_time_pct` 50 pentru un check-in la timp și unul întârziat; recenzia ascunsă lipsește din profil și din notă; utilizatorul obișnuit nu poate apela `admin_set_provider`; adminul poate.
- [ ] FAIL → migrație → PASS. Commit.

### Task 2: Baza de date — raportări, DAC7, Datele mele
**Files:** Create `supabase/migrations/20261212000009_reports.sql`, `supabase/tests/reports_test.sql`.

**Produces:** `public.reports(id, reporter_id, target_type, target_id text, reason, details, status 'open'|'dismissed'|'resolved', decision, resolved_at, created_at)`; RLS: insert propriu, select propriu sau admin. `resolve_report(p_id bigint, p_action text, p_note text)` (admin). `dac7_report(p_year int, p_quarter int)` (admin). `my_data()`.
- [ ] pgTAP: utilizatorul raportează și își vede raportarea, nu o vede pe a altuia; nu poate raporta în numele altuia; nu poate apela `resolve_report`/`dac7_report`; adminul: `hide_review` ascunde recenzia, `ban_user` pe mesaj suspendă expeditorul și îi anulează task-urile deschise, raportorul primește notificare; `dac7_report` pentru T4 2026: venitul = manopera transferată, fără bon, fără task-urile din alt trimestru; `my_data` conține task-urile proprii și nu ale altora.
- [ ] FAIL → migrație → PASS. Commit.

### Task 3: Edge Functions — `resolve-dispute`, poze la reclamație, suspendare la accept
**Files:** Create `supabase/functions/resolve-dispute/{handler.ts,handler_test.ts,index.ts}`; Modify `_shared/payouts.ts` (`release` acceptă `done` sau `disputed` și o sumă de manoperă mai mică), `_shared/types.ts`, `_shared/fake.ts`, `_shared/fake_stripe.ts` (`refunds.create/list`), `open-dispute/handler.ts` (`photoPaths` max. 3, sub `<task_id>/`), `accept-task/handler.ts` (refuză suspendat și task cerut altcuiva în primele 2h).

**Interfaces:** `resolveDispute(adminId, { taskId, outcome, refundBani?, note }, deps: PayDeps)`.
- [ ] Teste Deno: non-admin → 403; task nedisputat → 409; `pay` → transfer bon + manoperă, `paid_out`; `partial` 1000 din 3000 → refund 1080, transfer 2000, ledger `refund` 1080; `refund` cu bonul nerambursat → refund manoperă + comision + bon, status `refunded`; `refund` cu bonul deja plătit → refund fără bon; a doua rulare → nimic nou în Stripe; refund reușit și transfer eșuat → reluarea face doar transferul; sumă parțială în afara limitelor → 400; `open-dispute` cu 4 poze sau cu cale străină → 400; accept de alt prestator pe task cerut direct în primele 2h → 409; prestator suspendat → 403.
- [ ] FAIL → implementare → PASS. Commit.

### Task 4: Aplicația — Raportează, check-in, SOS cu locație, Cere ajutor, poze la reclamație, Datele mele, cont suspendat
**Files:** Create `app/components/ReportButton.tsx`, `app/lib/location.ts`; Modify `app/app/task/[id].tsx`, `app/app/user/[id].tsx`, `app/app/chat/[taskId].tsx` (apăsare lungă pe mesaj → Raportează), `app/app/task/new.tsx` (`?provider=<id>`), `app/app/(tabs)/profile.tsx` (Datele mele, Panou admin), `app/lib/account.ts` + `app/app/_layout.tsx` (ecran „Cont suspendat”), `app/components/TaskCard.tsx` (`refunded` → „Rambursat”).
- [ ] `EXPO_OFFLINE=1 npx expo install expo-location`.
- [ ] Teste jest: Raportează nu trimite fără motiv, trimite `{reporter_id, target_type, target_id, reason, details}`; profilul public arată „% la timp” și butonul „Cere ajutor” doar pentru prestatori; SOS cheamă 112 și arată coordonatele. → FAIL, implementare → PASS. Commit.

### Task 5: Aplicația — panoul admin
**Files:** Create `app/app/admin/index.tsx` (cozi: reclamații, raportări, prestatori de verificat, export DAC7), `app/app/admin/dispute/[id].tsx`, `app/lib/dac7.ts` (`toCsv(rows)`); Modify `app/app/_layout.tsx`.
- [ ] Teste jest: `toCsv` pune ghilimele la câmpuri cu virgulă/ghilimele și scrie lei cu 2 zecimale; ecranul de reclamație trimite `{taskId, outcome:'partial', refundBani, note}` la `resolve-dispute`; fără motivare → eroare, nimic trimis. → FAIL, implementare → PASS; `npx tsc --noEmit` curat. Commit.

### Task 6: Verificare și predare
- [ ] `./scripts/test-db.sh`, `cd supabase/functions && deno task test`, `cd app && npx jest && npx tsc --noEmit` → toate PASS.
- [ ] README + `docs/beta-checklist.md`: cum devii admin, pașii de test pentru reclamații (cele 3 rezultate, sumele în Stripe), raportări, suspendare, check-in, Cere ajutor, DAC7.
- [ ] PR către `main`.

# Beezly

Roiul de vecini: task-uri mici și plătite în București, Sector 3. Aplicație Expo (iOS + Android) cu backend Supabase și plăți Stripe Connect (doar **Test mode** în beta).

- Design aprobat: [docs/2026-12-11-beezly-v1-design.md](docs/2026-12-11-beezly-v1-design.md)
- Plan 1 (fluxul de bani): [docs/plans/](docs/plans/)
- Verificare manuală înainte de beta: [docs/beta-checklist.md](docs/beta-checklist.md)

## Structură

```
app/                       aplicația Expo (expo-router)
  app/(auth)/login.tsx     login cu telefon + cod SMS
  app/(tabs)/              Acasă, Caută, +, Mesaje, Profil
  app/task/new.tsx         postare task în 3 pași + salvare card (PaymentSheet)
  app/task/[id].tsx        Accept / Confirmă plata / Gata + bon / Am primit / Reclamație
  app/provider/onboard.tsx date fiscale DAC7 + onboarding Stripe Express
supabase/
  migrations/              schema, RLS, bucket-ul privat pentru bonuri, cron
  functions/_shared/       money.ts (toate regulile de bani, folosit și de aplicație), payouts.ts, db.ts
  functions/<nume>/        un Edge Function per acțiune; logica în handler.ts, testată în handler_test.ts
  tests/                   teste pgTAP pentru RLS
```

Toate sumele sunt întregi în **bani** (1 leu = 100 bani). Comision 8% din manoperă, plătit de client, niciodată pe bon.

## Cum rulezi local

Ai nevoie de Node 22+, Docker, [Supabase CLI](https://supabase.com/docs/guides/cli), [Deno](https://deno.com) 2 și [Stripe CLI](https://docs.stripe.com/stripe-cli).

```bash
supabase start                      # Postgres, Auth, Storage local; afișează URL-ul și cheile
supabase db reset                   # aplică migrațiile (inclusiv categoriile)
cp supabase/functions/.env.example supabase/functions/.env   # completează cheile Stripe de TEST
supabase functions serve --env-file supabase/functions/.env
stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook

cd app
cp .env.example .env                # URL + anon key de la supabase start, pk_test_ de la Stripe
npm install
npx expo run:ios                    # sau run:android; Stripe are cod nativ, deci nu merge în Expo Go
```

Login local: numărul `0700000001` (client), `0700000002` (prestator) sau `0700000003` (admin), cod `123456`.

## Teste

```bash
cd supabase/functions && deno task test     # logica de bani și toate Edge Functions (Stripe și DB false)
supabase test db                            # RLS (pgTAP) pe stack-ul Supabase local
./scripts/test-db.sh                        # aceleași teste pe un Postgres simplu, fără Docker (fără pgTAP folosește scripts/minitap.sql)
cd app && npm test && npx tsc --noEmit      # aplicația
```

La fiecare push, GitHub Actions (`.github/workflows/ci.yml`) rulează toate trei: Deno, `tsc` + Jest și testele SQL.

## Variabile de mediu

Edge Functions (`supabase secrets set ...` în producție, `supabase/functions/.env` local):

| Variabilă | Ce e |
|---|---|
| `STRIPE_SECRET_KEY` | cheia secretă Stripe, **doar `sk_test_…`**; funcțiile refuză să pornească cu altă cheie |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` al endpoint-ului de webhook pentru contul Beezly (`setup_intent.succeeded`) |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | `whsec_…` al endpoint-ului Connect (`account.updated` de la conturile prestatorilor) |
| `BETA_MANUAL_ID` | `true` în beta: webhook-ul Stripe nu atinge `id_verified`, îl pune adminul de mână |
| `CRON_SECRET` | un șir lung aleator; doar cron-ul care îl trimite poate rula `release-due` și `send-push` |
| `EXPO_ACCESS_TOKEN` | opțional; doar dacă activezi „Enhanced push security” în contul Expo |
| `ONBOARD_RETURN_URL` | opțional; implicit `beezly://provider/onboard` |

`SUPABASE_URL` și `SUPABASE_SERVICE_ROLE_KEY` le pune Supabase singur.

Aplicația (`app/.env`): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_…`).

## Deploy (proiect Supabase în regiunea UE)

```bash
supabase link --project-ref <ref>
supabase db push
supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_WEBHOOK_SECRET=whsec_... STRIPE_CONNECT_WEBHOOK_SECRET=whsec_... BETA_MANUAL_ID=true CRON_SECRET=...
supabase functions deploy
```

Apoi, o singură dată, în SQL Editor (pentru cron-uri și pentru notificările push):

```sql
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
select vault.create_secret('<aceeași valoare ca CRON_SECRET>', 'cron_secret');
```

În Stripe Dashboard (Test mode): Connect activat și **două** webhook-uri către același URL `https://<ref>.supabase.co/functions/v1/stripe-webhook`: unul pentru „Your account” cu `setup_intent.succeeded`, unul pentru „Connected accounts” cu `account.updated`. Fiecare are secretul lui. Pentru SMS-uri reale, configurează un furnizor (de ex. Twilio) în Supabase Auth.

## Panoul admin

Contul de admin se face o singură dată, în SQL Editor:

```sql
update profiles set is_admin = true where phone = '407xxxxxxxx';
```

Apoi în aplicație: Profil → **Panou admin**. Are patru secțiuni:

- **Reclamații**: task-urile cu reclamație. „Rezolvă” arată ce spune clientul, pozele, bonul și conversația; alegi plată integrală, rambursare parțială (cât returnezi din manoperă) sau rambursare totală și scrii motivarea, pe care o primesc amândoi. Banii îi mută `resolve-dispute`.
- **Raportări**: ce au raportat utilizatorii (task, profil, recenzie, mesaj). Respingi, marchezi rezolvat, ascunzi recenzia sau suspenzi autorul. Motivarea o primesc și cel care a raportat, și cel afectat (DSA art. 17).
- **Prestatori**: bifezi „Identitate verificată” după apelul video (Stripe Test mode nu verifică acte reale) și, opțional, „Cazier curat”. Prestatorul vede task-uri doar când are și identitatea bifată și `payouts_enabled` (vine de la Stripe).
- **DAC7**: alegi anul și trimestrul și exporți CSV-ul (nume legal, CNP, adresă, data nașterii, task-uri plătite, venit fără bonuri, comision). IBAN-ul e în Stripe Dashboard.

Ridicarea unei suspendări (după o contestație pe e-mail) se face din SQL:

```sql
update profiles set banned_at = null, banned_reason = null where phone = '407xxxxxxxx';
```

## Notificări push

Aplicația își înregistrează telefonul la intrare (`push_tokens`). Triggere în baza de date pun notificările într-o coadă (`notifications`): task nou în zonă (sau „îți cere ajutorul” doar celui cerut), acceptat, a ajuns (check-in), confirmă plata, gata, reclamație și decizia ei, bon rambursat, bani primiți, task anulat, mesaj nou (fără textul mesajului), decizii pe raportări. La fiecare rând nou, `pg_net` cheamă `send-push`, care le trimite prin Expo Push API; un cron la 1 minut prinde ce a rămas.

Pe telefon ai nevoie de un **development build** (Expo Go nu mai primește push pe Android) și de un proiect EAS: `npx eas init` pune `extra.eas.projectId` în `app.json`. Pe Android mai trebuie configurat FCM (cheia de server în contul Expo), pe iOS cheia APNs se face automat la `eas build`.

## Ce face fiecare funcție

| Funcție | Cine o cheamă | Ce face |
|---|---|---|
| `stripe-onboard` | prestatorul | creează (o dată) contul Express RO și dă link-ul de onboarding |
| `setup-card` | clientul | salvează cardul pentru blocări ulterioare (SetupIntent) |
| `accept-task` | prestatorul | ia task-ul atomic (primul câștigă), blochează manoperă + 8% + buget; un task „Cere ajutor” e 2h doar al celui cerut |
| `confirm-hold` | clientul | 3D Secure pentru blocare; după 2h fără confirmare task-ul redevine public |
| `mark-done` | prestatorul | verifică bonul, încasează manoperă + 8% + bon, eliberează restul |
| `confirm-delivery` | clientul | „Am primit”: transferă bonul și manopera imediat |
| `open-dispute` | clientul | în 48h de la „gata”: oprește plata manoperei; până la 3 poze |
| `resolve-dispute` | adminul | plată integrală, rambursare parțială sau totală; sigur la rulare dublă |
| `cancel-accepted` | clientul / prestatorul | după acceptare: prestatorul renunță (task-ul redevine public) sau clientul anulează cu cel puțin 12h înainte; blocarea de pe card se anulează |
| `release-due` | cron, la 5 min | bon după 30 min, manoperă după 48h, reîncearcă transferurile eșuate, expiră blocările vechi |
| `stripe-webhook` | Stripe | `account.updated`, `setup_intent.succeeded` |
| `expire_open_tasks()` | cron SQL, la 5 min | task-urile deschise neacceptate expiră la 1h după oră; clientul primește „Task expirat” |
| `price_hint()` | aplicația, la postare | „De obicei vecinii plătesc X–Y lei”: sfertul de jos/sus al manoperei plătite în categorie (min. 5 task-uri) |
| `my_honey()` | profilul | Mierea și nivelul (doar afișare) |
| `cancel_task()` | clientul (RPC) | anulează un task încă deschis (nu are bani blocați) |
| `send-push` | baza de date (pg_net) + cron la 1 min | trimite coada de notificări prin Expo, șterge telefoanele dezactivate |

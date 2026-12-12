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
supabase db reset                   # aplică migrațiile + seed (categoriile)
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
./scripts/test-db.sh                        # aceleași teste pgTAP pe un Postgres simplu, fără Docker
cd app && npm test && npx tsc --noEmit      # aplicația
```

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

## Cum verifici un prestator în beta

Stripe Test mode nu verifică acte reale, așa că insigna „Identitate verificată” o pune adminul după un apel video:

```sql
update profiles set id_verified = true where phone = '407xxxxxxxx';
```

Prestatorul vede task-uri și poate accepta doar când are și `id_verified` și `payouts_enabled` (vine de la Stripe).

Insigna opțională „Cazier curat” (după ce omul îți arată cazierul; nu se cere nimănui):

```sql
update profiles set record_checked_at = now() where phone = '407xxxxxxxx';
```

## Notificări push

Aplicația își înregistrează telefonul la intrare (`push_tokens`). Triggere în baza de date pun notificările într-o coadă (`notifications`): task nou în zonă, acceptat, confirmă plata, gata, reclamație, bon rambursat, bani primiți, task anulat, mesaj nou (fără textul mesajului). La fiecare rând nou, `pg_net` cheamă `send-push`, care le trimite prin Expo Push API; un cron la 1 minut prinde ce a rămas.

Pe telefon ai nevoie de un **development build** (Expo Go nu mai primește push pe Android) și de un proiect EAS: `npx eas init` pune `extra.eas.projectId` în `app.json`. Pe Android mai trebuie configurat FCM (cheia de server în contul Expo), pe iOS cheia APNs se face automat la `eas build`.

## Ce face fiecare funcție

| Funcție | Cine o cheamă | Ce face |
|---|---|---|
| `stripe-onboard` | prestatorul | creează (o dată) contul Express RO și dă link-ul de onboarding |
| `setup-card` | clientul | salvează cardul pentru blocări ulterioare (SetupIntent) |
| `accept-task` | prestatorul | ia task-ul atomic (primul câștigă), blochează manoperă + 8% + buget |
| `confirm-hold` | clientul | 3D Secure pentru blocare; după 2h fără confirmare task-ul redevine public |
| `mark-done` | prestatorul | verifică bonul, încasează manoperă + 8% + bon, eliberează restul |
| `confirm-delivery` | clientul | „Am primit”: transferă bonul și manopera imediat |
| `open-dispute` | clientul | în 48h de la „gata”: oprește plata manoperei |
| `release-due` | cron, la 5 min | bon după 30 min, manoperă după 48h, reîncearcă transferurile eșuate, expiră blocările vechi |
| `stripe-webhook` | Stripe | `account.updated`, `setup_intent.succeeded` |
| `send-push` | baza de date (pg_net) + cron la 1 min | trimite coada de notificări prin Expo, șterge telefoanele dezactivate |
